import { expect, test } from "vitest";
import {
  areaFor,
  lineOf,
  namePlaces,
  nearestTo,
  secondMarks,
  secondsAt,
  unitMarks,
  xAt,
  yAt,
  type ChartShot,
} from "./chart-shape.ts";

const sample = (seconds: number, { pressure = 9, flow = 2, weight = 18 as number | undefined } = {}) => ({
  seconds,
  pressure,
  flow,
  weight,
});
const shotOf = (seconds: number, targetYield: number | undefined = 36): ChartShot => ({
  samples: [sample(0), sample(seconds)],
  targetYield,
});
const area = areaFor(400, 200, []);

test("the time fits both shots, and grows in large steps while one pours", () => {
  const secondsFor = (behind: number, now: number) => areaFor(400, 200, [shotOf(behind), shotOf(now)]).seconds;
  expect(secondsFor(28, 5)).toBe(32);
  expect(secondsFor(40, 5)).toBe(43);
  expect([secondsFor(28, 29), secondsFor(28, 29.1), secondsFor(28, 39), secondsFor(28, 39.1)]).toEqual([
    32, 42, 42, 52,
  ]);
});

test("a pressure or flow above the usual gets a taller scale, rather than being cut off", () => {
  expect(unitMarks(area)).toEqual([0, 3, 6, 9]);
  const high = areaFor(400, 200, [undefined, { samples: [sample(1, { pressure: 11 })], targetYield: 36 }]);
  expect(unitMarks(high)).toEqual([0, 3, 6, 9, 12]);
  expect(secondMarks(area)).toEqual([10, 20, 30]);
});

test("the weight's line is just below the top mark at the target yield", () => {
  const shot = (weight: number, targetYield: number | undefined) => ({ samples: [sample(0, { weight })], targetYield });
  const top = yAt(area, 8.1).toFixed(1);
  expect(lineOf(area, "weight", shot(50, 50))).toBe(`M44.0 ${top}`);
  // Without a target, as if it were a usual one.
  expect(lineOf(area, "weight", shot(36, undefined))).toBe(`M44.0 ${top}`);
});

test("where the scale said nothing, there's a gap", () => {
  const samples = [1, 2, undefined, 4, 5].map((weight, index) => ({ ...sample(index), weight }));
  expect(lineOf(area, "weight", { samples, targetYield: 36 }).match(/[ML]/g)?.join("")).toBe("MLML");
});

test("names are at least 20 apart, whichever line is on top", () => {
  const places = namePlaces(area, { samples: [sample(20, { pressure: 2, flow: 2.1, weight: 8 })], targetYield: 36 });
  const heights = places.map(({ y }) => y);
  expect(places).toHaveLength(3);
  expect(heights[0]! - heights[1]!).toBeGreaterThanOrEqual(20);
  expect(heights[1]! - heights[2]!).toBeGreaterThanOrEqual(20);
  expect(namePlaces(area, { samples: [{ ...sample(1), weight: undefined }], targetYield: 36 })).toHaveLength(2);
  expect(namePlaces(area, { samples: [], targetYield: 36 })).toEqual([]);
});

test("the sample at a moment is the nearest one, and there's none after the end", () => {
  const shot = { samples: [sample(0), sample(1), sample(2.5)], targetYield: 36 };
  expect([0.4, 0.6, 1.4, 2.4, 2.9].map((seconds) => nearestTo(shot, seconds))).toEqual([0, 1, 1, 2, 2]);
  expect([1.75, 3.1, -1].map((seconds) => nearestTo(shot, seconds))).toEqual([undefined, undefined, undefined]);
  expect(secondsAt(area, xAt(area, 12.3))).toBeCloseTo(12.3);
});
