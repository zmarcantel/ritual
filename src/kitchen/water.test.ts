import { expect, test } from "vitest";
import { NOTHING_MEASURED, percentOf, readWaterUse, waterFor, withMeasured } from "./water.ts";

const three = (mm: number, size: number) =>
  [1, 2, 3].reduce((use) => withMeasured(use, "steam", mm, size), NOTHING_MEASURED);

test("it says nothing until it has been measured three times", () => {
  const twice = withMeasured(withMeasured(NOTHING_MEASURED, "steam", 1, 20), "steam", 1, 20);
  expect(waterFor(twice.steam, 40)).toBeUndefined();
  expect(waterFor(withMeasured(twice, "steam", 1, 20).steam, 40)).toBeCloseTo(2);
});

test("what's newer counts for more, so a change shows soon", () => {
  let use = three(1, 20);
  for (let time = 0; time < 5; time++) use = withMeasured(use, "steam", 2, 20);
  const now = waterFor(use.steam, 20)!;
  expect(now).toBeGreaterThan(1.7);
  expect(now).toBeLessThan(2);
});

test("each cleaning has its own", () => {
  const use = withMeasured(three(1, 20), { cleaning: "Forward flush" }, 3, 1);
  expect(use.cleanings["Forward flush"]).toEqual({ mm: 3, size: 1, times: 1 });
  expect(use.steam?.times).toBe(3);
});

test("it reads back what was kept, and leaves out what makes no sense", () => {
  const use = withMeasured(three(1, 20), { cleaning: "Forward flush" }, 3, 1);
  expect(readWaterUse(JSON.parse(JSON.stringify(use)))).toEqual(use);
  expect(readWaterUse({ steam: { mm: 1, size: 0, times: 3 }, cleanings: { x: "y" } })).toEqual(NOTHING_MEASURED);
});

test("the tank is in percent of a usual refill, in steps of 5 and rounded down", () => {
  const twice = [44, 44].reduce((use, mm) => withMeasured(use, "refill", mm, 1), NOTHING_MEASURED);
  expect(percentOf(44, twice, 4)).toBeUndefined();
  const known = withMeasured(twice, "refill", 44, 1);
  const percent = (level: number) => percentOf(level, known, 4);
  expect([50, 44, 43.9, 24, 23.9, 5.9, 4, 0].map(percent)).toEqual([100, 100, 95, 50, 45, 0, 0, 0]);
  // Then it says nothing about how much there is.
  expect(percentOf(20, known, 44)).toBeUndefined();
});
