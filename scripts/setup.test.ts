// What nothing else would notice if it changed: the versions, the build's settings, and which tests run.
// @vitest-environment node

import { execFile } from "node:child_process";
import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { promisify } from "node:util";
import { resolveConfig } from "vite";
import { expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const configFile = join(root, "vite.config.ts");
const readJson = async (path: string) => JSON.parse(await readFile(join(root, path), "utf8"));

test("the skin has the same version everywhere", async () => {
  const [{ version }, manifest] = await Promise.all([
    readJson("package.json"),
    readJson("src/public/skin-manifest.json"),
  ]);
  expect(manifest.version).toBe(version);
});

test("the build refuses anything but the skin, supports old tablets, and works from any address", async () => {
  const config = await resolveConfig({ root, configFile, logLevel: "silent" }, "build");
  expect(config.plugins.map(({ name }) => name)).toContain("only-the-skin");
  expect(config.build.target).toEqual(["chrome91", "ios16.7"]);
  expect(config.base).toBe("./");
});

async function list(...options: string[]): Promise<{ file: string }[]> {
  const vitest = join(root, "node_modules/vitest/vitest.mjs");
  const { stdout } = await promisify(execFile)(process.execPath, [vitest, "list", "--json", ...options], { cwd: root });
  return JSON.parse(stdout);
}

test("every test file runs", async () => {
  const files = globSync("**/*.test.{ts,tsx}", { cwd: root, exclude: ["node_modules", "guide", "build"] });
  const found = (await list("--filesOnly")).map(({ file }) => relative(root, file));
  expect(found.sort()).toEqual(files.sort());
});

test("there are long tests, or `npm run test:long` would pass without running any", async () => {
  expect(await list("--tagsFilter=long")).not.toHaveLength(0);
});
