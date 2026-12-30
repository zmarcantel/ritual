import { expect, test } from "vitest";
import { longestIn, nearest, readNumber } from "./typed.ts";

test("numbers can have a comma, and a minus as Ritual writes it", () => {
  expect(["18.5", "18,5", "−5", "18g", "", "x"].map(readNumber)).toEqual([18.5, 18.5, -5, 18, undefined, undefined]);
});

test("what's typed is the nearest allowed, and needn't be a large step", () => {
  expect([132, 9, 1_000].map((value) => nearest({ min: 10, max: 300, step: 5 }, value))).toEqual([132, 10, 300]);
  expect(nearest({ min: 0.4, max: 2, step: 0.1 }, 0.84)).toBe(0.8);
});

test("a field takes the longest value there is, and no more", () => {
  expect(longestIn({ min: 7, max: 25, step: 0.1 })).toBe("25.0");
  expect(longestIn({ min: 15, max: 120, step: 1 })).toBe("120");
  expect(longestIn({ min: -90, max: 20, step: 5 })).toBe("-90");
  expect(longestIn({ min: 0.95, max: 1.1, step: 0.01 })).toBe("1.00");
});
