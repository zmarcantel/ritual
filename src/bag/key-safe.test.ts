import { afterEach, expect, test } from "vitest";
import { createKeySafe, type Drawer } from "./key-safe.ts";

const KEY = "a-made-up-key-0123456789";
afterEach(() => localStorage.clear());

/** A browser's storage. `refuses` is what it can't keep. */
function drawer(refuses: (value: unknown) => boolean = () => false) {
  let kept: unknown;
  const all: Drawer = {
    get: async () => kept,
    async put(value) {
      if (refuses(value)) throw new DOMException("The object can not be cloned.", "DataCloneError");
      kept = value;
    },
    async clear() {
      kept = undefined;
    },
  };
  return { ...all, look: () => kept };
}

test("the browser guards what unlocks the key, and what's kept says nothing", async () => {
  const place = drawer();
  expect(await createKeySafe(place).keep("claude", KEY)).toEqual({ ai: "claude", model: "haiku", how: "locked" });
  expect(JSON.stringify(localStorage)).not.toContain(KEY);
  await expect(crypto.subtle.exportKey("raw", place.look() as CryptoKey)).rejects.toThrow(/extractable/);
  // As after Ritual was closed.
  const later = createKeySafe(place);
  expect(later.kept).toEqual({ ai: "claude", model: "haiku", how: "locked" });
  expect(await later.open()).toBe(KEY);
});

test("a browser that can't keep such a thing hides the key", async () => {
  const place = drawer((value) => !(value instanceof Uint8Array));
  expect(await createKeySafe(place).keep("google", KEY)).toEqual({ ai: "google", model: "flash", how: "hidden" });
  expect(JSON.stringify(localStorage)).not.toContain(KEY);
  expect(await createKeySafe(place).open()).toBe(KEY);
});

test("without any storage, it's there until Ritual closes", async () => {
  const place = drawer(() => true);
  const safe = createKeySafe(place);
  expect(await safe.keep("openai", KEY)).toEqual({ ai: "openai", model: "luna", how: "forgotten" });
  expect([safe.kept?.ai, await safe.open()]).toEqual(["openai", KEY]);
  expect(createKeySafe(place).kept).toBeUndefined();
});

test("either half alone opens nothing, and clearing leaves neither", async () => {
  const place = drawer();
  const safe = createKeySafe(place);
  await safe.keep("claude", KEY);
  expect(await createKeySafe(drawer()).open()).toBeUndefined();
  await safe.clear();
  expect([safe.kept, await safe.open(), place.look(), localStorage.length]).toEqual([
    undefined,
    undefined,
    undefined,
    0,
  ]);
});

test("something else in its place is ignored", async () => {
  for (const text of ["", "null", "[]", '{"ai":"other","how":"locked","nonce":"","text":""}', '{"ai":"claude"}']) {
    localStorage.setItem("ritual.ai", text);
    expect(createKeySafe(drawer()).kept).toBeUndefined();
  }
});

test("the chosen model stays with the key, and goes with it", async () => {
  for (const place of [drawer(), drawer(() => true)]) {
    const safe = createKeySafe(place);
    await safe.keep("claude", KEY);
    safe.choose("opus");
    expect([safe.kept?.model, await safe.open()]).toEqual(["opus", KEY]);
    await safe.keep("openai", KEY);
    expect(safe.kept?.model).toBe("luna");
    await safe.clear();
  }
});

test("a model that this AI doesn't have is its cheapest", async () => {
  const safe = createKeySafe(drawer());
  await safe.keep("claude", KEY);
  safe.choose("sol");
  expect(safe.kept?.model).toBe("haiku");
});

test("clearing also forgets a key that was only there until Ritual closes", async () => {
  const safe = createKeySafe(drawer(() => true));
  await safe.keep("openai", KEY);
  await safe.clear();
  expect([safe.kept, await safe.open()]).toEqual([undefined, undefined]);
});
