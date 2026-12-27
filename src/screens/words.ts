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
