import { expect, test } from "vitest";
import { extraTime, STEAM_OPTIONS, stopsAt, timingOf } from "./steaming.ts";

const BY_HAND = { ...STEAM_OPTIONS, stopsItself: false };

test("the extra time follows the time", () => {
  expect([25, 5, 40].map((seconds) => extraTime(seconds, STEAM_OPTIONS))).toEqual([4, 1, 7]);
  expect(stopsAt(25, STEAM_OPTIONS)).toBe(29);
});

test("without an automatic stop there's still a limit, which the machine can take", () => {
  expect([25, 60, 90].map((seconds) => stopsAt(seconds, BY_HAND))).toEqual([120, 180, 255]);
});

test.each([
  [0, { type: "soon", left: 30 }],
  [25.9, { type: "soon", left: 5 }],
  [26, { type: "getReady", in: 3 }],
  [28.9, { type: "getReady", in: 1 }],
  [29, { type: "now" }],
  [31.9, { type: "now" }],
  [32, { type: "over", by: 2 }],
  [35.2, { type: "over", by: 5 }],
])("at %fs of 30s, it's %o", (seconds, timing) => {
  expect(timingOf(seconds, 30)).toEqual(timing);
});
