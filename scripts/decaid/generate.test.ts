// @vitest-environment node

import { appendFile, copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { parse } from "yaml";
import { channelTypes, generateTypes, routeTypes, type AsyncApi } from "./generate.ts";

/** Makes our corrections look as if someone had changed them. */
let correctionsChanged = false;
vi.mock(import("node:fs/promises"), async (importOriginal) => {
  const original = await importOriginal();
  const readFile = async (...args: Parameters<typeof original.readFile>) => {
    const content = await original.readFile(...args);
    const isOurs = args[0] instanceof URL && args[0].pathname.endsWith("/corrections.ts");
    return isOurs && correctionsChanged ? `${content.toString()}// changed` : content;
  };
  return { ...original, readFile: readFile as typeof original.readFile };
});

const pinned = join(import.meta.dirname, "../../.decaid");
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

/** Copies the pinned specs to a directory that only the running test uses. */
async function copySpecs() {
  const directory = await mkdtemp(join(tmpdir(), "ritual-types-"));
  onTestFinished(() => rm(directory, { recursive: true }));
  for (const spec of ["rest_v1.yml", "websocket_v1.yml"]) await copyFile(join(pinned, spec), join(directory, spec));
  return { directory, read: (name: string) => readFile(join(directory, name), "utf8") };
}

test("covers every route and channel, and only runs again when something changed", async () => {
  const { directory, read } = await copySpecs();
  expect(await generateTypes(directory)).toBe(true);

  const { paths } = parse(await read("rest_v1.yml"));
  const operations = Object.values<object>(paths).flatMap((path) => METHODS.filter((method) => method in path));
  expect((await read("rest.ts")).match(/^export const \w+ = async/gm)).toHaveLength(operations.length);

  expect((await read("routes.ts")).match(/^  "[A-Z]+ \/.*": \{/gm)).toHaveLength(operations.length);

  const channels = await read("websocket.ts");
  const { channels: specified }: AsyncApi = parse(await read("websocket_v1.yml"));
  for (const { address } of Object.values(specified)) expect(channels).toContain(`"${address}": {`);

  expect(await generateTypes(directory)).toBe(false);
});

test("runs again when either spec changes, or our corrections do", async () => {
  const { directory } = await copySpecs();
  await generateTypes(directory);

  await appendFile(join(directory, "rest_v1.yml"), "\n# changed\n");
  expect(await generateTypes(directory)).toBe(true);
  await appendFile(join(directory, "websocket_v1.yml"), "\n# changed\n");
  expect(await generateTypes(directory)).toBe(true);

  correctionsChanged = true;
  onTestFinished(() => void (correctionsChanged = false));
  expect(await generateTypes(directory)).toBe(true);
  expect(await generateTypes(directory)).toBe(false);
});

test("fails on an invalid spec, and tries again next time", async () => {
  const { directory, read } = await copySpecs();
  const spec = await read("rest_v1.yml");
  await writeFile(join(directory, "rest_v1.yml"), spec.replace(/^openapi:.*$/m, "openapi: nonsense"));

  await expect(generateTypes(directory)).rejects.toThrow("validation failed");
  await expect(generateTypes(directory)).rejects.toThrow("validation failed");
});

test("finds a route's body and query among its function's arguments", () => {
  const types = routeTypes({
    paths: {
      "/shots/{id}": {
        get: { parameters: [{ in: "path" }] },
        put: { parameters: [{ in: "path" }, { in: "query" }], requestBody: {} },
      },
    },
  });
  expect(types).toContain(
    `"GET /shots/{id}": { body: undefined; query: undefined; reply: Reply<typeof rest.getShotsId> }`,
  );
  const put = "Parameters<typeof rest.putShotsId>";
  expect(types).toContain(`"PUT /shots/{id}": { body: ${put}[1]; query: ${put}[2]; reply: `);
});

test("two routes can't end up with the same name", () => {
  const paths = { "/shots/latest": { get: {} }, "/shots-latest": { get: {} } };
  expect(() => routeTypes({ paths })).toThrow("would both be called getShotsLatest");
});

test("sorts a channel's messages by direction", () => {
  const ref = ($ref: string) => ({ $ref });
  const types = channelTypes({
    channels: {
      Display: { address: "display", messages: { state: ref("#/m/State"), command: ref("#/m/Command") } },
      Logs: { address: "logs", messages: { line: ref("#/m/Line") } },
    },
    operations: {
      state: { action: "receive", channel: ref("#/channels/Display"), messages: [ref("#/x/state")] },
      command: { action: "send", channel: ref("#/channels/Display"), messages: [ref("#/x/command")] },
      logs: { action: "receive", channel: ref("#/channels/Logs") },
    },
    components: {
      messages: {
        State: { payload: ref("#/s/DisplayState") },
        Command: { payload: ref("#/s/DisplayCommand") },
        Line: { payload: ref("#/s/LogLine") },
      },
      schemas: {},
    },
  });

  expect(types).toContain(`"display": { receive: DisplayState; send: DisplayCommand };`);
  expect(types).toContain(`"logs": { receive: LogLine; send: never };`);
});
