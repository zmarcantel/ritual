import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { generate } from "orval";
import { parse, stringify } from "yaml";
import { correctRestSpec } from "./corrections.ts";

/** The parts of an AsyncAPI document that the WebSocket types are made from. */
export interface AsyncApi {
  channels: Record<string, { address: string; messages: Record<string, Reference> }>;
  operations: Record<string, { action: "send" | "receive"; channel: Reference; messages?: Reference[] }>;
  components: { messages: Record<string, { payload: Reference }>; schemas: Record<string, object> };
}
interface Reference {
  $ref: string;
}

/**
 * Turns the specs in `directory` into TypeScript, beside them: `rest.ts`, `websocket-schemas.ts` and `websocket.ts`.
 * Returns whether it had to, because it's skipped when nothing that affects the result has changed.
 */
export async function generateTypes(directory: string): Promise<boolean> {
  const rest = await readFile(join(directory, "rest_v1.yml"), "utf8");
  const websocket = await readFile(join(directory, "websocket_v1.yml"), "utf8");

  const stampFile = join(directory, "types.stamp");
  const stamp = await stampOf(rest, websocket);
  if ((await readFile(stampFile, "utf8").catch(() => undefined)) === stamp) return false;
  // Removed first, so that failing partway doesn't leave old types that look up to date.
  await rm(stampFile, { force: true });

  const asyncApi: AsyncApi = parse(websocket);
  await runOrval(directory, "rest", correctRestSpec(parse(rest)));
  await runOrval(directory, "websocket-schemas", schemasOnly(asyncApi));
  await writeFile(join(directory, "websocket.ts"), channelTypes(asyncApi));

  await writeFile(stampFile, stamp);
  return true;
}

/** Changes when the specs, orval, or our own code here does. */
async function stampOf(...specs: string[]): Promise<string> {
  const hash = createHash("sha256");
  const orval = new URL(import.meta.resolve("orval/package.json"));
  const ours = [new URL(import.meta.url), new URL("./corrections.ts", import.meta.url)];
  for (const content of [...specs, ...(await Promise.all([orval, ...ours].map((url) => readFile(url, "utf8"))))]) {
    hash.update(content).update("\0");
  }
  return hash.digest("hex");
}

/** Writes `name`.ts from an OpenAPI document. Throws if orval finds the document invalid. */
async function runOrval(directory: string, name: string, document: object): Promise<void> {
  const input = join(directory, `${name}.input.yml`);
  await mkdir(directory, { recursive: true });
  await writeFile(input, stringify(document));
  try {
    await generate(
      {
        input: { target: input },
        output: {
          target: join(directory, `${name}.ts`),
          client: "fetch",
          override: { enumGenerationType: "union" },
        },
      },
      directory,
      // Without throwOnError, orval only prints that a document is invalid, and carries on.
      { throwOnError: true, logLevel: "warn" },
    );
  } finally {
    await rm(input, { force: true });
  }
}

/** orval only reads OpenAPI. The WebSocket spec describes its messages the same way, so they can be moved into one. */
function schemasOnly({ components }: AsyncApi): object {
  return {
    openapi: "3.1.0",
    info: { title: "Decaid's WebSocket messages", version: "1" },
    paths: {},
    components: { schemas: components.schemas },
  };
}

/** Which messages each channel carries, which orval has no notion of. */
export function channelTypes({ channels, operations, components }: AsyncApi): string {
  const used = new Set<string>();
  const lines = Object.entries(channels).map(([name, channel]) => {
    const typesFor = (action: "send" | "receive") => {
      const types = Object.values(operations)
        .filter((operation) => operation.action === action && lastPart(operation.channel) === name)
        // An operation that lists no messages can carry any of its channel's.
        .flatMap((operation) => operation.messages?.map(lastPart) ?? Object.keys(channel.messages))
        .map((message) => schemaOf(name, message));
      for (const type of types) used.add(type);
      return types.length > 0 ? [...new Set(types)].join(" | ") : "never";
    };
    return `  ${JSON.stringify(channel.address)}: { receive: ${typesFor("receive")}; send: ${typesFor("send")} };`;
  });

  function schemaOf(channel: string, message: string): string {
    const reference = channels[channel]?.messages[message];
    const payload = reference && components.messages[lastPart(reference)]?.payload;
    if (!payload?.$ref) throw new Error(`The WebSocket spec's ${channel} channel has no schema for ${message}.`);
    return lastPart(payload);
  }

  return [
    `import type { ${[...used].sort().join(", ")} } from "./websocket-schemas.ts";`,
    "",
    "/** What each channel sends us (`receive`), and what we can send it (`send`), by its address. */",
    "export interface Channels {",
    ...lines,
    "}",
    "",
  ].join("\n");
}

function lastPart({ $ref }: Reference): string {
  return $ref.slice($ref.lastIndexOf("/") + 1);
}
