// @vitest-environment node

import { expect, test, vi } from "vitest";
import { newerRelease, pin, type Release } from "./release.ts";
import { sha256, type DecaidLock } from "./sync.ts";

const lock: DecaidLock = {
  track: "stable",
  tag: "v0.9.5",
  commit: "old",
  specs: { "assets/api/rest_v1.yml": "old" },
  apps: {
    "linux-x64": { name: "decaid-linux-x86_64-v0.9.5.AppImage", sha256: "old" },
    "darwin-arm64": { name: "decaid-macos-v0.9.5.zip", sha256: "old" },
    android: { name: "decaid-android-v0.9.5.apk", sha256: "old" },
  },
};
const release = (tag_name: string, more: Partial<Release> = {}): Release => ({
  tag_name,
  draft: false,
  assets: [],
  ...more,
});
const newest = (track: DecaidLock["track"], pinned: string, ...tags: string[]) =>
  newerRelease(
    tags.map((tag) => release(tag)),
    { ...lock, track, tag: pinned },
  )?.tag_name;

test("the newest release is found by its number, not by its place in the list", () => {
  expect(newest("stable", "v0.9.5", "v0.9.6", "v0.10.0", "v0.9.7", "v0.9.5")).toBe("v0.10.0");
});

test("there's nothing to do for the same release, or an older one", () => {
  expect(newest("stable", "v0.9.5", "v0.9.5", "v0.9.4")).toBeUndefined();
});

test("only the beta track follows betas, and a stable release is newer than its betas", () => {
  expect(newest("stable", "v0.9.5", "v0.9.6-beta.2")).toBeUndefined();
  expect(newest("beta", "v0.9.5", "v0.9.6-beta.2", "v0.9.6-beta.10")).toBe("v0.9.6-beta.10");
  expect(newest("beta", "v0.9.6-beta.2", "v0.9.6", "v0.9.6-beta.3")).toBe("v0.9.6");
  expect(newest("beta", "v0.9.6", "v0.9.6-beta.3")).toBeUndefined();
});

test("drafts and other tags are passed over", () => {
  expect(newerRelease([release("v1.0.0", { draft: true }), release("nightly")], lock)).toBeUndefined();
});

const SUMS = "decaid-v0.9.6-SHA256SUMS.txt";
const next = release("v0.9.6", { assets: [{ name: SUMS, browser_download_url: "https://example.test/sums" }] });
const serving = (sums: string) =>
  vi.fn<typeof fetch>(async (url) => {
    if (url === "https://api.github.com/repos/decentespresso/decaid/commits/v0.9.6")
      return Response.json({ sha: "new" });
    if (url === "https://raw.githubusercontent.com/decentespresso/decaid/new/assets/api/rest_v1.yml") {
      return new Response("the spec");
    }
    if (url === "https://example.test/sums") return new Response(sums);
    return new Response("", { status: 404 });
  });

test("pins the commit, the specs and the apps of a release", async () => {
  const sums = [
    "aaa  decaid-linux-x86_64-v0.9.6.AppImage",
    "bbb  decaid-macos-v0.9.6.dmg",
    "ccc *decaid-macos-v0.9.6.zip",
    "ddd  decaid-android-v0.9.6.apk",
    "",
  ].join("\n");
  const pinned = await pin(next, lock, serving(sums));
  expect(pinned.lock).toEqual({
    track: "stable",
    tag: "v0.9.6",
    commit: "new",
    specs: { "assets/api/rest_v1.yml": sha256("the spec") },
    apps: {
      "linux-x64": { name: "decaid-linux-x86_64-v0.9.6.AppImage", sha256: "aaa" },
      "darwin-arm64": { name: "decaid-macos-v0.9.6.zip", sha256: "ccc" },
      android: { name: "decaid-android-v0.9.6.apk", sha256: "ddd" },
    },
  });
  expect(pinned.specs.get("assets/api/rest_v1.yml")).toBe("the spec");
});

test("refuses a release without the app that we test with", async () => {
  await expect(pin(next, lock, serving("aaa  something-else.zip"))).rejects.toThrow("has nothing for decaid-linux");
  await expect(pin(release("v0.9.6"), lock, serving(""))).rejects.toThrow(`has no ${SUMS}`);
});
