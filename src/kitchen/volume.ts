import type { Quantity } from "../components/quantity.ts";
import { settledNumber } from "../components/quantity.ts";
import type { Range } from "../components/range.ts";

/** What people here count water in. Ritual itself always counts in ml. */
export type VolumeUnit = "oz" | "ml";

/** One US fluid ounce. */
const OUNCE_ML = 29.5735;

export const inUnit = (ml: number, unit: VolumeUnit): number => (unit === "oz" ? ml / OUNCE_ML : ml);
export const toMl = (value: number, unit: VolumeUnit): number => (unit === "oz" ? value * OUNCE_ML : value);

/** As it's shown: to a tenth of an ounce, or a whole ml. */
export function volumeOf(ml: number, unit: VolumeUnit): Quantity & { readonly unit: VolumeUnit } {
  const value = inUnit(ml, unit);
  return { value: unit === "oz" ? Number(value.toFixed(1)) : Math.round(value), unit };
}

/** "6.5oz" or "190ml". */
export function writtenVolume(ml: number, unit: VolumeUnit): string {
  return settledNumber(volumeOf(ml, unit).value) + unit;
}

const HALF_OUNCE = 0.5;

/** By 10ml, or half an ounce, and never outside of what was given in ml. */
export function volumeRange(minMl: number, maxMl: number, unit: VolumeUnit): Range {
  if (unit === "ml") return { min: minMl, max: maxMl, step: 10 };
  const halves = (ml: number, round: (value: number) => number) => round(inUnit(ml, "oz") / HALF_OUNCE) * HALF_OUNCE;
  return { min: halves(minMl, Math.ceil), max: halves(maxMl, Math.floor), step: HALF_OUNCE };
}
