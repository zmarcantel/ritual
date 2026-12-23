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

/** The parts of an OpenAPI document that the list of routes is made from. */
export interface OpenApi {
  paths: Record<string, Partial<Record<Method, Operation>>>;
}
interface Operation {
  parameters?: { in: "path" | "query" | "header" | "cookie" }[];
  requestBody?: object;
}
const METHODS = ["get", "put", "post", "delete", "patch"] as const;
type Method = (typeof METHODS)[number];

/**
 * Turns the specs in `directory` into TypeScript, beside them: `rest.ts` and `routes.ts`, and `websocket-schemas.ts` and
 * `websocket.ts`. Returns whether it had to, because it's skipped when nothing that affects the result has changed.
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
  const openApi = correctRestSpec(parse(rest)) as OpenApi;
  await runOrval(directory, "rest", openApi);
  await writeFile(join(directory, "routes.ts"), routeTypes(openApi));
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
          override: { enumGenerationType: "union", operationName: (_, path, method) => functionName(method, path) },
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

/** What the function for a request is called in `rest.ts`, such as `getApiV1MachineState`. */
function functionName(method: string, path: string): string {
  const words = path.split(/[^A-Za-z0-9]+/).filter((word) => word !== "");
  return method + words.map((word) => word[0]?.toUpperCase() + word.slice(1)).join("");
}

/** What each route takes and answers, by its method and path, which orval only gives as functions. */
export function routeTypes({ paths }: OpenApi): string {
  const names = new Set<string>();
  const lines = Object.entries(paths).flatMap(([path, operations]) =>
    METHODS.flatMap((method) => {
      const operation = operations[method];
      if (!operation) return [];
      const name = functionName(method, path);
      if (names.has(name)) throw new Error(`Two of the REST spec's routes would both be called ${name}.`);
      names.add(name);

      // orval's functions take each path parameter, then the body, then the query.
      let position = path.match(/\{/g)?.length ?? 0;
      const argument = (exists: boolean) => (exists ? `Parameters<typeof rest.${name}>[${position++}]` : "undefined");
      const body = argument(operation.requestBody !== undefined);
      const query = argument(operation.parameters?.some((parameter) => parameter.in === "query") ?? false);
      const route = JSON.stringify(`${method.toUpperCase()} ${path}`);
      return [`  ${route}: { body: ${body}; query: ${query}; reply: Reply<typeof rest.${name}> };`];
    }),
  );

  return [
    `import type * as rest from "./rest.ts";`,
    "",
    "/** Each status a request can be answered with, and the body that comes with it. */",
    "type Reply<Request extends (...args: never[]) => Promise<{ status: number }>> =",
    "  Awaited<ReturnType<Request>> extends infer Response",
    "    ? Response extends { status: infer Status; data: infer Body }",
    "      ? { status: Status; body: Body }",
    "      : Response extends { status: infer Status } // Sent bit by bit, such as progress.",
    "        ? { status: Status; body: ReadableStream }",
    "        : never",
    "    : never;",
    "",
    "/** What each route takes (`body` and `query`), and what it can answer (`reply`), by its method and path. */",
    "export interface Routes {",
    ...lines,
    "}",
    "",
  ].join("\n");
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
