// @vitest-environment node

import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { notesOf, setVersion, tagRelease } from "./release.ts";

const FILES = ["package.json", "package-lock.json", "src/public/skin-manifest.json"];
const NOTES = "It makes coffee.\n\n## New\n\n- A heading that git would take for a comment.";
const ours = join(import.meta.dirname, "../..");

let root: string;
const git = (...parameters: string[]) => promisify(execFile)("git", parameters, { cwd: root });
beforeEach(async () => {
  // Nobody's own git settings, such as signing or hooks.
  vi.stubEnv("GIT_CONFIG_GLOBAL", "/dev/null");
  for (const who of ["AUTHOR", "COMMITTER"]) {
    vi.stubEnv(`GIT_${who}_NAME`, "Someone");
    vi.stubEnv(`GIT_${who}_EMAIL`, "someone@example.test");
  }
  root = await mkdtemp(join(tmpdir(), "ritual-release-"));
  await mkdir(join(root, "src/public"), { recursive: true });
  for (const file of FILES) await cp(join(ours, file), join(root, file));
  await setVersion(root, "0.2.0");
  await git("init", "--quiet");
  await git("add", ".");
  await git("commit", "--quiet", "--message", "release: v0.2.0");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true });
});

test("the version changes in every file, and nothing else does", async () => {
  await setVersion(root, "9.8.7");
  for (const file of FILES) {
    const before = JSON.parse(await readFile(join(ours, file), "utf8"));
    const after = JSON.parse(await readFile(join(root, file), "utf8"));
    const own = before.packages?.[""];
    if (own) own.version = "9.8.7";
    expect(after).toEqual({ ...before, version: "9.8.7" });
  }
  await expect(setVersion(root, "v1")).rejects.toThrow("isn't a version");
});

test("the notes come back from the tag, with their headings", async () => {
  expect(await tagRelease(root, `${NOTES}\n`)).toBe("v0.2.0");
  expect(await notesOf(root, "v0.2.0")).toBe(NOTES);
});

test("what isn't committed can't be tagged, nor a release without notes", async () => {
  await expect(tagRelease(root, " \n")).rejects.toThrow("needs notes");
  await writeFile(join(root, "package.json"), "{}");
  await expect(tagRelease(root, NOTES)).rejects.toThrow("aren't committed");
});

test("a tag that's for another version, or made by hand, isn't a release", async () => {
  await git("tag", "v0.2.0");
  await expect(notesOf(root, "v0.2.0")).rejects.toThrow("has no notes");
  await expect(notesOf(root, "v0.3.0")).rejects.toThrow("package.json says 0.2.0");
});
