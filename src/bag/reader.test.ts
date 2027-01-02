// What becomes of somebody's key.

import { afterEach, expect, test } from "vitest";
import { AIS, type AiProblem } from "./ais.ts";
import { createKeySafe, type Drawer } from "./key-safe.ts";
import { createReader } from "./reader.ts";

const KEY = "a-made-up-key-0123456789";
afterEach(() => localStorage.clear());

function drawer() {
  let kept: unknown;
  const all: Drawer = {
    get: async () => kept,
    put: async (value) => void (kept = value),
    clear: async () => void (kept = undefined),
  };
  return { ...all, look: () => kept };
}
/** Claude, which says this to any key. */
const claudeSays = (problem: AiProblem | undefined) => ({
  ...AIS,
  claude: { ...AIS.claude, check: async () => problem },
});

test("a key that the AI refuses isn't kept", async () => {
  const place = drawer();
  const safe = createKeySafe(place);
  const reader = createReader(safe, claudeSays("badKey"));
  expect(await reader.connect("claude", KEY)).toBe("badKey");
  expect(reader.connected).toBeUndefined();
  expect(safe.kept).toBeUndefined();
  expect(await safe.open()).toBeUndefined();
  expect(place.look()).toBeUndefined();
  expect(localStorage).toHaveLength(0);
});

test("disconnecting deletes the key from the tablet, also for the next time Ritual opens", async () => {
  const place = drawer();
  const reader = createReader(createKeySafe(place), claudeSays(undefined));
  expect(await reader.connect("claude", KEY)).toBeUndefined();
  expect(reader.connected).toMatchObject({ ai: "claude" });
  await reader.disconnect();
  expect(reader.connected).toBeUndefined();
  // As after Ritual was closed.
  const later = createKeySafe(place);
  expect(later.kept).toBeUndefined();
  expect(await later.open()).toBeUndefined();
  expect(place.look()).toBeUndefined();
  expect(localStorage).toHaveLength(0);
});
