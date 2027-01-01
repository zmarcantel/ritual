import { expect, test } from "vitest";
import { FIRST_RING_LIGHT, readRingLight, screenFor } from "./ring-light.ts";

test("at most it's as bright as Decaid can make it, and at the least the screen stays as it is", () => {
  expect(screenFor(FIRST_RING_LIGHT)).toBe(99);
  expect(screenFor({ size: 5, brightness: 60 })).toBe(60);
  expect(screenFor({ size: 5, brightness: 40 })).toBeUndefined();
  // Without the white, there's no light.
  expect(screenFor({ size: 0, brightness: 100 })).toBeUndefined();
});

test("what makes no sense is as it is at first", () => {
  expect(readRingLight({ size: 20, brightness: 50 }, FIRST_RING_LIGHT)).toEqual({ size: 20, brightness: 50 });
  expect(readRingLight({ size: 90, brightness: "much" }, FIRST_RING_LIGHT)).toEqual(FIRST_RING_LIGHT);
});
