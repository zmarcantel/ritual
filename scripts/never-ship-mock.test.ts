// @vitest-environment node

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterEach, beforeEach, expect, test } from "vitest";
import { neverShipMock } from "./never-ship-mock.ts";

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "ritual-build-"));
});
afterEach(() => rm(directory, { recursive: true }));

async function buildSkin(source: string) {
  const entry = join(directory, "skin.ts");
  await writeFile(entry, source);
  const lib = { entry, formats: ["es" as const] };
  return build({ configFile: false, logLevel: "silent", plugins: [neverShipMock()], build: { write: false, lib } });
}

const units = JSON.stringify(join(import.meta.dirname, "../mock/units.ts"));

test("a skin that uses the mock doesn't build", async () => {
  await expect(buildSkin(`import { seconds } from ${units}; console.log(seconds(1));`)).rejects.toThrow("never ship");
});

test("nor does one that imports it without using it", async () => {
  await expect(buildSkin(`import ${units};`)).rejects.toThrow("mock/units.ts, imported by");
});

test("a skin that only uses its types does, since those disappear", async () => {
  await expect(buildSkin(`import type { Millis } from ${units}; export type T = Millis;`)).resolves.toBeDefined();
});
