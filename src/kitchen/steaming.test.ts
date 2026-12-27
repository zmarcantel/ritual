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
  [10, { type: "soon" }],
  [20, { type: "nearly", left: 5 }],
  [24.4, { type: "nearly", left: 1 }],
  [24.5, { type: "onTime" }],
  [25.5, { type: "onTime" }],
  [26.2, { type: "over", by: 1, isTooLong: false }],
  [28, { type: "over", by: 3, isTooLong: true }],
])("at %fs of 25s, it's %o", (seconds, timing) => {
  expect(timingOf(seconds, 25, 29)).toEqual(timing);
});
