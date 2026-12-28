import { expect, test } from "vitest";
import { POINTS, toCurve, type Measured } from "./shot-curve.ts";

const shot = (seconds: number, begin = 0): readonly Measured[] =>
  Array.from({ length: seconds * 4 + 1 }, (_, index) => ({
    at: begin + index * 250,
    pressure: index / 10 + 1,
    flow: 2,
  }));

test("a shot of any length has the same number of points, from its first water to its last", () => {
  const still = (at: number) => ({ at, pressure: 0, flow: 0 });
  const curve = toCurve([still(0), still(5_000), ...shot(20, 10_000), still(40_000)])!;
  expect(curve.pressure).toHaveLength(POINTS);
  expect(curve.pressure[0]).toBeCloseTo(1);
  expect(curve.pressure[120]).toBeCloseTo(5);
  expect(curve.pressure[240]).toBeCloseTo(9);
  expect(curve.flow[77]).toBeCloseTo(2);
});

test("a purge isn't a shot, and a wild value doesn't bend the picture", () => {
  expect(toCurve([])).toBeUndefined();
  expect(toCurve(shot(5))).toBeUndefined();
  const wild = shot(20).map((each, index) => (index === 40 ? { ...each, pressure: 900 } : each));
  expect(Math.max(...Array.from(toCurve(wild)!.pressure))).toBeLessThanOrEqual(12);
});
