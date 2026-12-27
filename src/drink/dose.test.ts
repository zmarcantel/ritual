import { expect, test } from "vitest";
import { doseFit } from "./dose.ts";

test.each([
  [0, "filling"],
  [19.7, "filling"],
  [19.8, "right"],
  [20.2, "right"],
  [20.3, "over"],
  [20.4, "over"],
  [21, "over"],
  [21.1, "tooFar"],
  [30, "tooFar"],
  // The empty cup.
  [115.8, "filling"],
] as const)("%sg of 20g is %s", (weight, fit) => {
  expect(doseFit(weight, 20)).toBe(fit);
});

test("the smallest dose has only its own number", () => {
  expect([6.9, 7, 7.1].map((weight) => doseFit(weight, 7))).toEqual(["filling", "right", "over"]);
});
