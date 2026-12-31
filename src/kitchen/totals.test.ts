import { expect, test } from "vitest";
import type { BurrsId, GrinderRecord, GrinderRecordId } from "../station/grinder.ts";
import { NOT_RATED, type CountedShot, type NotedDrink, type ShotId } from "../station/saved-shot.ts";
import { periodsOf, pumpRan, shotsIn, shotsSince, steamRan, totalsOf, wornBurrs } from "./totals.ts";

const at = (year: number, month: number, day: number, hour = 9) => new Date(year, month - 1, day, hour).getTime();
let number = 0;
const shot = (madeAt: number, change: Partial<CountedShot> = {}): CountedShot => ({
  id: String(number++) as ShotId,
  madeAt,
  recipe: { dose: 20, targetYield: 40, grind: "1.5", temperature: 93 },
  weight: 40,
  seconds: 30,
  rating: NOT_RATED,
  grinder: undefined,
  coffee: { id: undefined, name: "Kiamabara", roaster: "Northside" },
  drink: undefined,
  profileTitle: "Adaptive v2",
  ...change,
});
const latte = (poured: number | undefined): NotedDrink => ({
  kind: "latte",
  name: "Latte",
  like: "latte",
  style: undefined,
  milk: { id: "whole", name: "Whole", density: 1.03, inDrink: 206, poured, seconds: 40 },
  water: undefined,
});

test("a year can only be chosen if there's another one, and the last two are enough", () => {
  expect(periodsOf([shot(at(2026, 11, 3)), shot(at(2026, 12, 3))])).toEqual(["lately", "all"]);
  expect(periodsOf([2023, 2025, 2026].map((year) => shot(at(year, 5, 1))))).toEqual(["lately", 2026, 2025, "all"]);
});

test("a time has its first and its last day", () => {
  const now = at(2027, 1, 5);
  const shots = [at(2026, 12, 6, 23), at(2026, 12, 7, 0), at(2026, 12, 31, 23), at(2027, 1, 1, 0), now].map((when) =>
    shot(when),
  );
  expect(shotsIn(shots, "lately", now)).toHaveLength(4);
  expect(shotsIn(shots, 2026, now)).toHaveLength(3);
  expect(shotsIn(shots, 2027, now)).toHaveLength(2);
  expect(shotsIn(shots, "all", now)).toHaveLength(5);
});

test("everything is added up, and what isn't noted is counted as that", () => {
  const water = { amount: 120, temperature: 85 };
  const americano: NotedDrink = { ...latte(undefined), name: "Americano", milk: undefined, water };
  const totals = totalsOf([
    shot(at(2026, 12, 1), { drink: latte(257.5) }),
    shot(at(2026, 12, 1, 15), { drink: latte(undefined) }),
    shot(at(2026, 12, 2), { drink: americano, coffee: { id: undefined, name: "Huila", roaster: "Harbor" } }),
    // Nobody had a scale, and another skin didn't say which coffee.
    shot(at(2026, 12, 3), { weight: undefined, coffee: undefined }),
  ]);
  expect(totals).toMatchObject({ shots: 4, days: 3, ground: 80, inCups: 120, roasters: 2, noted: 3 });
  expect(totals.coffees).toEqual([
    { name: "Kiamabara", more: "Northside", count: 2 },
    { name: "Huila", more: "Harbor", count: 1 },
  ]);
  expect(totals.drinks.map(({ name, count }) => [name, count])).toEqual([
    ["Latte", 2],
    ["Americano", 1],
  ]);
  expect(totals.milk.ml).toBeCloseTo(450);
  // Only one of the two pitchers was on the scale.
  expect(totals.leftOver.ml).toBeCloseTo(50);
  expect(totals.leftOver.drinks).toBe(1);
  expect(totals.hotWater).toEqual({ ml: 120, drinks: 1 });
});

test("the same name from two roasters is two coffees", () => {
  const of = (roaster: string) => shot(at(2026, 12, 1), { coffee: { id: undefined, name: "House", roaster } });
  expect(totalsOf([of("Northside"), of("Harbor")]).coffees).toHaveLength(2);
});

const [ONE, TWO, THREE] = ["one", "two", "three"] as [BurrsId, BurrsId, BurrsId];
const grinder = (model: string, first: BurrsId, ...others: BurrsId[]): GrinderRecord => {
  const set = (id: BurrsId) => ({ id, name: undefined, size: 64, shape: "flat" as const });
  return {
    id: model as GrinderRecordId,
    nickname: undefined,
    brand: "Mazzer",
    model,
    burrs: [set(first), ...others.map(set)],
    burrsIn: first,
    step: 0.1,
    catchCup: undefined,
    changedElsewhere: undefined,
  };
};

test("older shots count for a grinder's burrs only if it has no others", () => {
  const with_ = (name: string, burrs?: BurrsId) => ({ grinder: { name, burrs } });
  const shots = [
    shot(at(2026, 10, 1)),
    shot(at(2026, 11, 1), with_("Mazzer Philos")),
    shot(at(2026, 12, 1), with_("Mazzer Philos", ONE)),
    shot(at(2026, 11, 2), with_("Mazzer Mini")),
    shot(at(2026, 12, 2), with_("Mazzer Mini", THREE)),
  ];
  const worn = wornBurrs(shots, [grinder("Philos", ONE), grinder("Mini", TWO, THREE)]);
  expect(worn.map(({ grinder: name, burrs, ground, shots: count }) => [name, burrs, ground, count])).toEqual([
    ["Mazzer Mini", THREE, 20, 1],
    ["Mazzer Philos", ONE, 40, 2],
    ["Mazzer Mini", undefined, 20, 1],
    [undefined, undefined, 20, 1],
  ]);
  expect(worn[1]!.since).toBe(at(2026, 11, 1));
});

test("how long the machine ran is only from shots that say it", () => {
  const shots = [shot(at(2026, 12, 1), { drink: latte(220) }), shot(at(2026, 12, 2), { seconds: undefined })];
  expect(pumpRan(shots)).toEqual({ seconds: 30, times: 1 });
  expect(steamRan(shots)).toEqual({ seconds: 40, times: 1 });
  expect(shotsSince(shots, at(2026, 12, 1))).toBe(1);
});
