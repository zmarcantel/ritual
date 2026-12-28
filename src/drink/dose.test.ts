import { expect, test } from "vitest";
import { doseFit } from "./dose.ts";

test.each([
  [0, "filling"],
  [19.8, "filling"],
  [19.9, "right"],
  [20.1, "right"],
  [20.2, "over"],
  [20.3, "tooFar"],
  [30, "tooFar"],
  // The empty cup.
  [115.8, "filling"],
] as const)("%sg of 20g is %s", (weight, fit) => {
  expect(doseFit(weight, 20)).toBe(fit);
});

test("a bean too many is the same for a small dose", () => {
  expect([6.8, 6.9, 7.1, 7.2, 7.3].map((weight) => doseFit(weight, 7))).toEqual([
    "filling",
    "right",
    "right",
    "over",
    "tooFar",
  ]);
});
