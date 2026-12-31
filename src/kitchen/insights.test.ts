import { expect, test } from "vitest";
import { createUnits } from "../components/units.ts";
import type { CountedShot, ShotId } from "../station/saved-shot.ts";
import { NOT_RATED } from "../station/saved-shot.ts";
import { FIRST_UNITS } from "./kitchen.ts";
import { dayNumber, insightFor, insightsOf, NO_INSIGHTS, readInsights, withShown, type Insight } from "./insights.ts";

const units = createUnits(() => FIRST_UNITS);
const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
const at = (month: number, day: number, hour = 9, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
let number = 0;
const shot = (madeAt: number, change: Partial<CountedShot> = {}): CountedShot => ({
  id: String(number++) as ShotId,
  madeAt,
  recipe: { dose: 20, targetYield: 40, grind: "1.5", temperature: 93 },
  weight: 45,
  seconds: 30,
  rating: NOT_RATED,
  grinder: undefined,
  coffee: { id: undefined, name: "Kiamabara", roaster: "Northside" },
  drink: undefined,
  profileTitle: "Adaptive v2",
  ...change,
});
const of = (shots: readonly CountedShot[], now: number) => insightsOf(shots, { units, clock, now });
const find = (all: readonly Insight[], id: string) => all.find((one) => one.id === id);

test("without shots there's nothing, and with a few nothing about habits", () => {
  expect(of([], at(12, 31))).toEqual([]);
  expect(of([shot(at(12, 30)), shot(at(12, 31))], at(12, 31)).map(({ id }) => id)).toEqual([]);
});

test("what's counted is right", () => {
  // October 1 to 30 with two a day but for a week, and one after midnight.
  const days = Array.from({ length: 30 }, (_, index) => index + 1).filter((day) => day < 11 || day > 17);
  const shots = days.flatMap((day) => [shot(at(10, day, 8, 30)), shot(at(10, day, 14))]);
  shots.push(shot(at(10, 21, 0, 40)));
  const all = of(shots, at(11, 20));
  expect(find(all, "ground")).toMatchObject({ number: "940g", what: "of coffee ground", more: "since October 1" });
  expect(find(all, "longest streak")).toMatchObject({ number: "13", more: "the longest, until October 30" });
  expect(find(all, "longest gap")).toMatchObject({ number: "7 days", more: "after October 10" });
  expect(find(all, "ratio")).toMatchObject({ number: "1:2.3" });
  // It could have begun in the middle of October.
  expect(find(all, "month October 2026")).toBeUndefined();
  expect(find(all, "first on weekdays")).toMatchObject({ number: "8:30" });
  // It was still the evening before.
  expect(find(all, "latest")).toMatchObject({ number: "0:40", more: "on October 21" });
  expect(find(all, "earliest")).toMatchObject({ number: "8:30" });
  // There's no streak now, and only one coffee.
  expect(find(all, "current streak")).toBeUndefined();
  expect(find(all, "coffees")).toBeUndefined();
  expect(find(all, "most profile")).toBeUndefined();
});

test("a month is compared with the one before it, if both are whole", () => {
  const made = (month: number, count: number) => Array.from({ length: count }, (_, day) => shot(at(month, day + 1)));
  const shots = [...made(9, 3), ...made(10, 12), ...made(11, 10), ...made(12, 2)];
  expect(find(of(shots, at(12, 3)), "month November 2026")).toMatchObject({
    number: "10",
    what: "shots in November",
    more: "2 fewer than in October",
  });
});

test("a tie is nobody's favorite", () => {
  const coffees = ["one", "two", "three"].map((name) => ({ id: undefined, name, roaster: "Northside" }));
  const even = coffees.flatMap((coffee) => Array.from({ length: 6 }, () => shot(at(12, 1), { coffee })));
  expect(find(of(even, at(12, 2)), "most coffee")).toBeUndefined();
  const more = [...even, shot(at(12, 1), { coffee: coffees[1]! })];
  expect(find(of(more, at(12, 2)), "most coffee")).toMatchObject({ number: "7", what: "shots of two" });
});

test("the 100th shot is news for three days", () => {
  const shots = Array.from({ length: 101 }, (_, index) => shot(at(12, 1 + Math.floor(index / 10))));
  expect(find(of(shots, at(12, 12)), "shot 100")).toMatchObject({ number: "100th", isNews: true });
  expect(find(of(shots, at(12, 13)), "shot 100")).toBeUndefined();
});

test("one a day, news first, and none again before the others", () => {
  const one = (id: string, isNews?: true): Insight => ({
    id,
    number: "1",
    what: "",
    more: "",
    ...(isNews && { isNews }),
  });
  let notes = NO_INSIGHTS;
  let all = [one("a"), one("b"), one("c")];
  const seen = [];
  for (let day = 1; day <= 6; day++) {
    if (day === 3) all = [...all, one("news", true)];
    const now = insightFor(all, notes, day)!;
    notes = withShown(notes, now, day);
    // It stays all day, also when something newer comes.
    expect(insightFor([one("newer", true), ...all], notes, day)).toBe(now);
    seen.push(now.id);
  }
  expect(seen).toEqual(["a", "b", "news", "c", "a", "b"]);
  expect(readInsights(JSON.parse(JSON.stringify(notes)))).toEqual(notes);
  expect(readInsights({ day: "x", shown: { a: "b" } })).toEqual(NO_INSIGHTS);
  expect(dayNumber(at(12, 31)) - dayNumber(at(12, 30, 23))).toBe(1);
});
