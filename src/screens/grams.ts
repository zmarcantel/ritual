// What somebody types about a bag, and back.

import { GRAMS_IN_OUNCE, type UnitChoices } from "../components/units.ts";

/** "250", "250g" or "249,5", or "12oz" where weights are in ounces. `null` if it's empty, and `undefined` if it isn't an amount. */
export function gramsIn(text: string, unit: UnitChoices["weight"]): number | null | undefined {
  const typed = text
    .trim()
    .replace(/\s*(g|oz)$/i, "")
    .replace(",", ".");
  if (typed === "") return null;
  if (!/^\d+(\.\d+)?$/.test(typed)) return undefined;
  const grams = Math.round(Number(typed) * (unit === "oz" ? GRAMS_IN_OUNCE : 1) * 10) / 10;
  return grams <= MOST_GRAMS ? grams : undefined;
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
