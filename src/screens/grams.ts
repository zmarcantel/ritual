// What somebody types about a bag, and back.

import { GRAMS_IN_OUNCE, UNIT_CHOICES, type UnitChoices } from "../components/units.ts";
import { grams, type Grams } from "../kitchen/units.ts";

type WeightUnit = UnitChoices["weight"];
const IN_GRAMS: Readonly<Record<WeightUnit, number>> = { g: 1, oz: GRAMS_IN_OUNCE };
const isWeightUnit = (text: string): text is WeightUnit => UNIT_CHOICES.weight.some((unit) => unit === text);

/**
 * "250", "249,5", "250g" or "12oz". A unit that's typed counts, and `usual` is for a number without one. `null` if it's empty, and
 * `undefined` if it isn't an amount.
 */
export function gramsIn(text: string, usual: WeightUnit): Grams | null | undefined {
  const typed = text.trim().toLowerCase();
  if (typed === "") return null;
  const [, amount, ending = usual] = /^(\d+(?:[.,]\d+)?)\s*([a-z]+)?$/.exec(typed) ?? [];
  if (amount === undefined || !isWeightUnit(ending)) return undefined;
  const weight = grams(Math.round(Number(amount.replace(",", ".")) * IN_GRAMS[ending] * 10) / 10);
  return weight <= MOST_GRAMS ? weight : undefined;
}
const MOST_GRAMS = 20_000;

/** "2026-12-14", as a date field has it. */
export function dateText(at: number): string {
  const date = new Date(at);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Noon of that day, or `null` if nobody said a day. */
export function dayIn(text: string): number | null {
  const at = new Date(`${text}T12:00:00`).getTime();
  return Number.isNaN(at) ? null : at;
}
