import { expect, test } from "vitest";
import { goesOnBy, held, marksFor, notchesFor, placeOf } from "./grind-scale.ts";

test("notches close up toward the ends, and beyond them there are none", () => {
  const at = (notch: number) => placeOf(notch, 457)?.x ?? Number.NaN;
  expect(at(0)).toBe(0);
  expect(at(1) - at(0)).toBeGreaterThan(at(10) - at(9));
  expect(at(-5)).toBeCloseTo(-at(5));
  expect(placeOf(14, 457)).toBeUndefined();
  // Every notch that can be seen has an element of its own.
  expect(placeOf(notchesFor(457) / 2, 457)).toBeUndefined();
  expect(placeOf(notchesFor(700) / 2, 700)).toBeUndefined();
});

test.each([
  [0.1, 10, 5],
  [1, 10, 5],
  [0.25, 4, 2],
  [0.2, 5, undefined],
  [0.5, 10, 5],
  [0.01, 10, 5],
])("a grinder with steps of %d has a number at every %dth", (step, long, middle) => {
  expect(marksFor(step)).toEqual({ long, middle });
});

test("a notch holds the scale a little, and lets go between two", () => {
  expect(held(24)).toBe(24);
  expect(held(24.2)).toBeLessThan(24.2);
  expect(held(24.5)).toBeCloseTo(24.5);
  expect(held(23.8)).toBeGreaterThan(23.8);
});

test("only a real push goes on, and ten notches at most", () => {
  expect([goesOnBy(5), goesOnBy(-5)]).toEqual([0, 0]);
  expect(goesOnBy(20)).toBeCloseTo(2.8);
  expect([goesOnBy(500), goesOnBy(-500)]).toEqual([10, -10]);
});
