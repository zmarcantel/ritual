import { expect, test } from "vitest";
import { daysBetween } from "./days.ts";
import { upkeepInWords, upkeepOf, type Reminder } from "./upkeep.ts";

const NOW = new Date(2027, 0, 20, 8).getTime();
const daysAgo = (days: number) => new Date(2027, 0, 20 - days, 21).getTime();
const each = (every: number): Reminder => ({ every, countsWaterOnly: false });
const words = (every: number, days: number | undefined) => {
  const countedFrom = days === undefined ? undefined : daysAgo(days);
  return upkeepOf([{ name: "Backflush", reminder: each(every), countedFrom }], NOW).map(upkeepInWords)[0];
};

test("a day begins at midnight, also when a clock changes", () => {
  expect(daysBetween(new Date(2027, 0, 1, 23, 59).getTime(), new Date(2027, 0, 2, 0, 1).getTime())).toBe(1);
  expect(daysBetween(new Date(2027, 0, 1).getTime(), new Date(2027, 11, 31).getTime())).toBe(364);
  expect(daysBetween(NOW, daysAgo(3))).toBe(0);
});

test("it counts up to the day, and past it", () => {
  expect(words(7, 0)).toEqual(["Today", "Backflush done"]);
  expect(words(7, 1)).toEqual(["1 day", "of 7 since Backflush"]);
  expect(words(7, 4)).toEqual(["4 days", "of 7 since Backflush"]);
  expect(words(7, 7)).toEqual(["7 days", "Backflush today"]);
  expect(words(7, 9)).toEqual(["9 days", "Backflush overdue"]);
  expect(words(1, 0)).toEqual(["Done", "Backflush today"]);
  expect(words(1, 1)).toEqual(["Not yet", "Backflush today"]);
  expect(words(1, 2)).toEqual(["2 days", "Backflush overdue"]);
  expect(words(7, undefined)).toEqual(["Not yet", "Backflush"]);
});

test("the most urgent comes first, and one without a reminder never", () => {
  const all = [
    { name: "never", reminder: undefined, countedFrom: daysAgo(90) },
    { name: "monthly", reminder: each(30), countedFrom: daysAgo(20) },
    { name: "weekly", reminder: each(7), countedFrom: daysAgo(6) },
  ];
  expect(upkeepOf(all, NOW).map(({ name, isDue }) => [name, isDue])).toEqual([
    ["weekly", false],
    ["monthly", false],
  ]);
});
