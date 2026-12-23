// @vitest-environment node

import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { parse } from "yaml";
import { channelTypes, generateTypes, type AsyncApi } from "./generate.ts";

const pinned = join(import.meta.dirname, "../../.decaid");
const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "ritual-types-"));
  for (const spec of ["rest_v1.yml", "websocket_v1.yml"]) await copyFile(join(pinned, spec), join(directory, spec));
});
afterEach(() => rm(directory, { recursive: true }));

const read = (name: string) => readFile(join(directory, name), "utf8");

test("covers every route and channel, and only runs again when something changed", async () => {
  expect(await generateTypes(directory)).toBe(true);

  const { paths } = parse(await read("rest_v1.yml"));
  const operations = Object.values<object>(paths).flatMap((path) => METHODS.filter((method) => method in path));
  expect((await read("rest.ts")).match(/^export const \w+ = async/gm)).toHaveLength(operations.length);

  const channels = await read("websocket.ts");
  const { channels: specified }: AsyncApi = parse(await read("websocket_v1.yml"));
  for (const { address } of Object.values(specified)) expect(channels).toContain(`"${address}": {`);

  expect(await generateTypes(directory)).toBe(false);
});

test("fails on an invalid spec, and tries again next time", async () => {
  const spec = await read("rest_v1.yml");
  await writeFile(join(directory, "rest_v1.yml"), spec.replace(/^openapi:.*$/m, "openapi: nonsense"));

  await expect(generateTypes(directory)).rejects.toThrow("validation failed");
  await expect(generateTypes(directory)).rejects.toThrow("validation failed");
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
