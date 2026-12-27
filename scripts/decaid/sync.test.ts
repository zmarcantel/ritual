// @vitest-environment node

import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { syncApp, syncSpecs, type DecaidLock } from "./sync.ts";

const SPEC = "openapi: 3.0.0\n";
const lock: DecaidLock = {
  track: "stable",
  tag: "v1.2.3",
  commit: "abc123",
  specs: { "assets/api/rest_v1.yml": createHash("sha256").update(SPEC).digest("hex") },
  apps: {
    "linux-x64": { name: "decaid.AppImage", sha256: createHash("sha256").update("app").digest("hex") },
    "darwin-arm64": { name: "decaid.zip", sha256: "" },
    android: { name: "decaid.apk", sha256: "" },
  },
};

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "ritual-sync-"));
});
afterEach(() => rm(directory, { recursive: true }));

const serving = (body: string, status = 200) => vi.fn<typeof fetch>(async () => new Response(body, { status }));

test("downloads a missing spec from the pinned commit", async () => {
  const download = serving(SPEC);

  expect(await syncSpecs(lock, directory, download)).toEqual(["rest_v1.yml"]);

  expect(await readFile(join(directory, "rest_v1.yml"), "utf8")).toBe(SPEC);
  expect(download).toHaveBeenCalledExactlyOnceWith(
    "https://raw.githubusercontent.com/decentespresso/decaid/abc123/assets/api/rest_v1.yml",
  );
});

test("doesn't download a spec it already has", async () => {
  await writeFile(join(directory, "rest_v1.yml"), SPEC);
  const download = serving(SPEC);

  expect(await syncSpecs(lock, directory, download)).toEqual([]);

  expect(download).not.toHaveBeenCalled();
});

test("replaces a spec that has been changed", async () => {
  await writeFile(join(directory, "rest_v1.yml"), "edited by hand");

  await syncSpecs(lock, directory, serving(SPEC));

  expect(await readFile(join(directory, "rest_v1.yml"), "utf8")).toBe(SPEC);
});

test("refuses a download with the wrong hash, and keeps none of it", async () => {
  await expect(syncSpecs(lock, directory, serving("something else"))).rejects.toThrow(/isn't the file that's pinned/);

  expect(await readdir(directory)).toEqual([]);
});

test("says what it couldn't download", async () => {
  await expect(syncSpecs(lock, directory, serving("", 404))).rejects.toThrow(/rest_v1\.yml: 404/);

  const offline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
  await expect(syncSpecs(lock, directory, offline)).rejects.toThrow(/needs an internet connection/);
});

test("downloads the app from the pinned release, once", async () => {
  const download = serving("app");

  const path = await syncApp(lock, "linux-x64", directory, download);
  await syncApp(lock, "linux-x64", directory, download);

  expect(await readFile(path, "utf8")).toBe("app");
  expect(download).toHaveBeenCalledExactlyOnceWith(
    "https://github.com/decentespresso/decaid/releases/download/v1.2.3/decaid.AppImage",
  );
});

test("refuses an app with the wrong hash, and keeps none of it", async () => {
  await expect(syncApp(lock, "darwin-arm64", directory, serving("app"))).rejects.toThrow(
    /isn't the file that's pinned/,
  );
  expect(await readdir(directory)).toEqual([]);
});
