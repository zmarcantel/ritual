// Short sentences about a shot, which more than one page has.

import { settledNumber, written } from "../components/quantity.ts";
import type { Shot } from "../station/shots.ts";

/** "18g at 2.4", or "18g" if nobody has said what the grinder is at. */
export function doseAtGrind(dose: number, grind: string | undefined): string {
  const weight = written({ value: dose, unit: "g" });
  return grind === undefined ? weight : `${weight} at ${grind}`;
}

/** "36.3g in 28s". Without a scale there's only the time. */
export function resultOf({ weight, seconds }: Shot): string {
  const time = secondsOf(seconds);
  return weight === undefined ? time : `${written({ value: weight, unit: "g" })} in ${time}`;
}

export const secondsOf = (seconds: number): string => `${Math.round(seconds)}s`;

/** "1:2", or "1:2.4". */
export const ratioOf = (dose: number, amount: number): string => `1:${settledNumber(amount / dose)}`;

const DAY_MS = 86_400_000;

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

function daysBetween(at: number, now: number): number {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  // A day with a clock change is an hour longer or shorter.
  return Math.max(0, Math.round((midnight(now) - midnight(at)) / DAY_MS));
}

/** "about 32s", or "at most 7min" if nobody has seen how long it takes here. */
export function lengthOf({ seconds, isMeasured }: { readonly seconds: number; readonly isMeasured: boolean }): string {
  const length = seconds < 120 ? secondsOf(seconds) : `${Math.round(seconds / 60)}min`;
  return `${isMeasured ? "about" : "at most"} ${length}`;
}
