// @vitest-environment node

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import solid from "@solidjs/vite-plugin";
import { build, type Plugin } from "vite";
import { expect, onTestFinished, test } from "vitest";
import { onlyTheSkin } from "./only-the-skin.ts";

const root = join(import.meta.dirname, "..");
// There's no such file: the plugin below makes it up.
const ENTRY = join(root, "src/made-up.ts");

/** Builds a skin whose only file of its own is `source`. */
async function buildSkin(source: string) {
  const skin: Plugin = {
    name: "skin",
    resolveId: (id) => (id === ENTRY ? id : null),
    load: (id) => (id === ENTRY ? source : null),
  };
  const lib = { entry: ENTRY, formats: ["es" as const], fileName: "skin" };
  return build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [skin, solid(), onlyTheSkin()],
    build: { write: false, lib },
  });
}
const file = (path: string) => JSON.stringify(join(root, path));

const units = file("test/mock/server/units.ts");

test("a skin that uses the mock doesn't build", async () => {
  await expect(buildSkin(`import { seconds } from ${units}; console.log(seconds(1));`)).rejects.toThrow("never ship");
});

test("nor does one that imports it without using it", async () => {
  await expect(buildSkin(`import ${units};`)).rejects.toThrow("test/mock/server/units.ts, imported by");
});

test("nor one that uses a script", async () => {
  await expect(buildSkin(`import ${file("scripts/decaid/corrections.ts")};`)).rejects.toThrow(
    "corrections.ts, imported",
  );
});

test("nor one that uses a file from a folder that nobody thought of", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ritual-build-"));
  onTestFinished(() => rm(directory, { recursive: true }));
  const other = join(directory, "other.ts");
  await writeFile(other, "console.log(1);");
  await expect(buildSkin(`import ${JSON.stringify(other)};`)).rejects.toThrow("other.ts, imported by");
});

test("a skin that only uses the mock's types does, since those disappear", async () => {
  await expect(buildSkin(`import type { Millis } from ${units}; export type T = Millis;`)).resolves.toBeDefined();
});

test("and so does one that uses its own code, the types from Decaid's API, and a package", async () => {
  const source = `import ${file("src/App.tsx")}; import ${file(".decaid/rest.ts")}; import "solid-js";`;
  await expect(buildSkin(source)).resolves.toBeDefined();
});
