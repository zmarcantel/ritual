// What somebody's shots add up to. What isn't noted with every shot comes with how many it's counted from, so that nobody takes it for all.

import type { BurrsId, GrinderRecord } from "../station/grinder.ts";
import { makeOf } from "../station/grinder.ts";
import type { CountedShot, NotedMilk } from "../station/saved-shot.ts";
import { daysBetween } from "./days.ts";

/** A year is its number. */
export type Period = "lately" | "all" | number;
const LATELY_DAYS = 30;

const yearOf = (at: number) => new Date(at).getFullYear();

/** Those that would say something else than all of them: a year only if there's another one. This year is there from its first shot on. */
export function periodsOf(shots: readonly CountedShot[]): readonly Period[] {
  const years = [...new Set(shots.map(({ madeAt }) => yearOf(madeAt)))].sort((a, b) => b - a);
  return ["lately", ...(years.length > 1 ? years.slice(0, 2) : []), "all"];
}

export const shotsIn = (shots: readonly CountedShot[], period: Period, now: number): readonly CountedShot[] =>
  shots.filter(
    ({ madeAt }) =>
      period === "all" || (period === "lately" ? daysBetween(madeAt, now) < LATELY_DAYS : yearOf(madeAt) === period),
  );

export interface Ranked {
  readonly name: string;
  /** Beside the name, such as the roaster. */
  readonly more: string;
  readonly count: number;
}

export interface Totals {
  readonly shots: number;
  readonly days: number;
  /** In g. */
  readonly ground: number;
  readonly inCups: number;
  /** The most brewed first. */
  readonly coffees: readonly Ranked[];
  readonly roasters: number;
  readonly drinks: readonly Ranked[];
  /** How many shots have a drink noted. */
  readonly noted: number;
  readonly milk: { readonly ml: number; readonly drinks: number };
  /** What was steamed and not for the drink, of those pitchers that were weighed. */
  readonly leftOver: { readonly ml: number; readonly drinks: number };
  readonly hotWater: { readonly ml: number; readonly drinks: number };
}

const sum = (numbers: readonly number[]) => numbers.reduce((all, one) => all + one, 0);
const isThere = <T>(value: T | undefined): value is T => value !== undefined;

function rank(all: readonly Omit<Ranked, "count">[]): readonly Ranked[] {
  const found = new Map<string, Ranked>();
  for (const { name, more } of all) {
    const key = `${name}\n${more}`;
    found.set(key, { name, more, count: (found.get(key)?.count ?? 0) + 1 });
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function totalsOf(shots: readonly CountedShot[]): Totals {
  const drinks = shots.map(({ drink }) => drink).filter(isThere);
  const milks = drinks.map(({ milk }) => milk).filter(isThere);
  const weighed = milks.flatMap(({ poured, inDrink, density }) =>
    poured === undefined ? [] : [Math.max(0, poured - inDrink) / density],
  );
  const waters = drinks.map(({ water }) => water?.amount).filter(isThere);
  const coffees = shots.map(({ coffee }) => coffee).filter((coffee) => coffee !== undefined && coffee.name !== "");
  return {
    shots: shots.length,
    days: new Set(shots.map(({ madeAt }) => new Date(madeAt).setHours(0, 0, 0, 0))).size,
    ground: sum(shots.map(({ recipe }) => recipe.dose).filter(isThere)),
    inCups: sum(shots.map(({ weight }) => weight).filter(isThere)),
    coffees: rank(coffees.map((coffee) => ({ name: coffee!.name, more: coffee!.roaster }))),
    roasters: new Set(coffees.map((coffee) => coffee!.roaster).filter(Boolean)).size,
    drinks: rank(drinks.map(({ name }) => ({ name, more: "" }))),
    noted: drinks.length,
    milk: { ml: sum(milks.map(steamed)), drinks: milks.length },
    leftOver: { ml: sum(weighed), drinks: weighed.length },
    hotWater: { ml: sum(waters), drinks: waters.length },
  };
}
const steamed = ({ poured, inDrink, density }: NotedMilk) => (poured ?? inDrink) / density;

/** What went through one set of burrs. */
export interface Worn {
  /** `undefined` for the shots that nobody noted a grinder with. */
  readonly grinder: string | undefined;
  /** `undefined` if the shots don't say which, and the grinder has several. */
  readonly burrs: BurrsId | undefined;
  /** In g. */
  readonly ground: number;
  readonly shots: number;
  /** The first and the last shot, in ms. */
  readonly since: number;
  readonly until: number;
}

/** The latest used first, and what isn't known last. */
export function wornBurrs(shots: readonly CountedShot[], records: readonly GrinderRecord[]): readonly Worn[] {
  const found = new Map<string, Worn>();
  for (const { grinder, recipe, madeAt } of shots) {
    const named = records.find((record) =>
      grinder?.burrs ? record.burrs.some(({ id }) => id === grinder.burrs) : makeOf(record) === grinder?.name,
    );
    // Before Ritual noted the burrs, a grinder with one set can only have used that one.
    const burrs = grinder?.burrs ?? (named?.burrs.length === 1 ? named.burrs[0].id : undefined);
    const key = burrs ?? `name ${grinder?.name}`;
    const before = found.get(key);
    found.set(key, {
      grinder: grinder?.name,
      burrs,
      ground: (before?.ground ?? 0) + (recipe.dose ?? 0),
      shots: (before?.shots ?? 0) + 1,
      since: Math.min(before?.since ?? madeAt, madeAt),
      until: Math.max(before?.until ?? madeAt, madeAt),
    });
  }
  const isKnown = ({ grinder }: Worn) => Number(grinder !== undefined);
  return [...found.values()].sort((a, b) => isKnown(b) - isKnown(a) || b.until - a.until);
}

/** How long something ran, in seconds, and in how many shots that was noted. */
export interface Ran {
  readonly seconds: number;
  readonly times: number;
}
const ranFor = (seconds: readonly number[]): Ran => ({ seconds: sum(seconds), times: seconds.length });
export const pumpRan = (shots: readonly CountedShot[]): Ran =>
  ranFor(shots.map(({ seconds }) => seconds).filter(isThere));
export const steamRan = (shots: readonly CountedShot[]): Ran =>
  ranFor(shots.map(({ drink }) => drink?.milk?.seconds).filter(isThere));

export const shotsSince = (shots: readonly CountedShot[], at: number): number =>
  shots.filter(({ madeAt }) => madeAt > at).length;
