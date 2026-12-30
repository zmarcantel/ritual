import { expect, test } from "vitest";
import { doseFilled, doseFit, doseSpilled } from "./dose.ts";

test.each([
  [0, "filling"],
  [19.8, "filling"],
  [19.9, "right"],
  [20.1, "right"],
  [20.2, "over"],
  [30, "over"],
  // An empty cup, most likely.
  [30.1, "somethingElse"],
] as const)("%dg of 20g is %s", (weight, fit) => {
  expect(doseFit(weight, 20)).toBe(fit);
});

test("a small dose is as exact, and cocoa needn't be", () => {
  expect([6.8, 6.9, 7.1, 7.2].map((weight) => doseFit(weight, 7))).toEqual(["filling", "right", "right", "over"]);
  expect([23.4, 23.5, 24.5, 24.6].map((weight) => doseFit(weight, 24, 0.5))).toEqual([
    "filling",
    "right",
    "right",
    "over",
  ]);
});

test("the last 2g take more of the band than any two before them, and it never goes back", () => {
  const steps = Array.from({ length: 181 }, (_, tenth) => doseFilled(tenth / 10, 18));
  expect(steps[0]).toBe(0);
  expect(steps.at(-1)).toBe(1);
  expect(steps.every((part, index) => index === 0 || part > steps[index - 1]!)).toBe(true);
  expect(1 - doseFilled(16, 18)).toBeGreaterThan(0.19);
  expect(doseFilled(2, 18)).toBeLessThan(0.1);
});

test("a little too much already shows, and there's an end to it", () => {
  expect(doseSpilled(18, 18)).toBe(0);
  expect(doseSpilled(18.5, 18)).toBeGreaterThan(0.4);
  expect(doseSpilled(25, 18)).toBe(1);
});
