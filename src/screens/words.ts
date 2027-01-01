// Short sentences about a shot, which more than one page has.

import { daysBetween } from "../kitchen/days.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Milk } from "../kitchen/milks.ts";
import type { Taste } from "../station/history.ts";
import { makeOf, type RitualGrinder } from "../station/grinder.ts";
import { settledNumber } from "../components/quantity.ts";
import type { Units } from "../components/units.ts";
import type { Shot } from "../station/shots.ts";

/** "18g at 2.4", or "18g" if nobody has said what the grinder is at. */
export function doseAtGrind(units: Units, dose: number, grind: string | undefined): string {
  const weight = units.written("weight", dose);
  return grind === undefined ? weight : `${weight} at ${grind}`;
}

/** "18g at 2.4, 36g out". */
export const shotInWords = (units: Units, { dose, grind, targetYield }: CoffeeRecipe): string =>
  `${doseAtGrind(units, dose, grind)}, ${units.written("weight", targetYield)} out`;

/** What its owner calls it, or else what it is. */
export const grinderName = (grinder: RitualGrinder): string => grinder.nickname ?? makeOf(grinder);

/** "36.3g in 28s". Without a scale there's only the time. */
export function resultOf(
  units: Units,
  { weight, seconds }: Pick<Shot, "weight"> & { readonly seconds: number | undefined },
): string {
  const cup = weight === undefined ? [] : [units.written("weight", weight)];
  const time = seconds === undefined ? [] : [secondsOf(seconds)];
  return [...cup, ...time].join(" in ");
}

export const secondsOf = (seconds: number): string => `${Math.round(seconds)}s`;

/** "1:2", or "1:2.4". */
export const ratioOf = (dose: number, amount: number): string => `1:${settledNumber(amount / dose)}`;

/** Another coffee needs another grind, and the grinder doesn't know that. */
export const turnGrinder = (to: string | undefined, from: string | undefined): string | undefined =>
  from && `Set the grinder to ${to}. It was at ${from}.`;

/** "today", "6 days ago", or "5 weeks ago". Days begin at midnight. */
export function daysAgo(at: number, now: number): string {
  const days = daysBetween(at, now);
  if (days < 14) return exactDaysAgo(at, now);
  return days < 70 ? `${Math.floor(days / 7)} weeks ago` : `${Math.floor(days / 30)} months ago`;
}

/** The same, but always in days, such as "20 days ago". A few of them matter to how a coffee brews. */
export function exactDaysAgo(at: number, now: number): string {
  const days = daysBetween(at, now);
  if (days === 0) return "today";
  return days === 1 ? "yesterday" : `${days} days ago`;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "today", "yesterday", "Sunday", "Dec 14", or "Dec 14, 2025". A weekday would be two days once a week has passed. */
export function dayOf(at: number, now: number): string {
  const days = daysBetween(at, now);
  if (days < 2) return exactDaysAgo(at, now);
  const [date, today] = [new Date(at), new Date(now)];
  if (days < 7) return DAYS[date.getDay()]!;
  return date.getFullYear() === today.getFullYear() ? monthAndDay(date) : dateOf(at);
}
const monthAndDay = (date: Date) => `${MONTHS[date.getMonth()]} ${date.getDate()}`;

/** "Dec 14, 2025". */
export function dateOf(at: number): string {
  const date = new Date(at);
  return `${monthAndDay(date)}, ${date.getFullYear()}`;
}

/** At the start of a line, or on its own. */
export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** "about 32s", or "at most 7min" if nobody has seen how long it takes here. */
export function lengthOf({ seconds, isMeasured }: { readonly seconds: number; readonly isMeasured: boolean }): string {
  const length = seconds < 120 ? secondsOf(seconds) : `${Math.round(seconds / 60)}min`;
  return `${isMeasured ? "about" : "at most"} ${length}`;
}

export const tasteName = (taste: Taste): string => taste[0]!.toUpperCase() + taste.slice(1);

/** Everything that can be turned, both ways. */
const OPPOSITES = {
  finer: "coarser",
  hotter: "cooler",
  "more yield": "less yield",
  "a bigger dose": "a smaller dose",
  coarser: "finer",
  cooler: "hotter",
  "less yield": "more yield",
  "a smaller dose": "a bigger dose",
} as const;
type Direction = keyof typeof OPPOSITES;
const HELPS: Readonly<Record<Taste, readonly Direction[]>> = {
  sour: ["finer", "hotter", "more yield"],
  bitter: ["coarser", "cooler", "less yield"],
  thin: ["less yield", "a bigger dose"],
  strong: ["more yield", "a smaller dose"],
};

/** "Finer, hotter, or more yield can help." Never only the grind, because it isn't always that. */
export function whatMayHelp(tastes: readonly Taste[]): string {
  if (tastes.includes("sour") && tastes.includes("bitter")) return "Both at once is often an uneven puck.";
  const all = tastes.flatMap((taste) => HELPS[taste]);
  // What helps one taste and makes the other worse is no advice.
  const [last, ...others] = [...new Set(all.filter((direction) => !all.includes(OPPOSITES[direction])))].reverse();
  if (!last) return "";
  const words = new Intl.ListFormat("en", { type: "disjunction" }).format([...others.reverse(), last]);
  return `${words[0]!.toUpperCase()}${words.slice(1)} can help.`;
}

/** "sour", or "sour and thin". */
export const tastesInWords = (tastes: readonly Taste[]): string => tastes.join(" and ");

/** What a milk's steam was at when its time was measured, if it's at something else now. */
export function calibratedElsewhere(units: Units, { calibratedAt, flow, temperature }: Milk): string | undefined {
  if (!calibratedAt) return undefined;
  if (calibratedAt.flow !== flow) return units.written("ml/s", calibratedAt.flow);
  return calibratedAt.temperature === temperature ? undefined : units.written("temperature", calibratedAt.temperature);
}

/** Beside a volume of milk: 175ml weigh 180g, and somebody who compares the two would think that one of them is wrong. */
export const onTheScale = (units: Units, milk: number): string => `${units.written("heap", milk)} on the scale`;
