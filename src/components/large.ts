// Amounts that grow over weeks. "4120g" is hard to read, so it's "4.1kg".

import type { Kind, Units } from "./units.ts";

export interface LargeNumber {
  readonly number: string;
  /** Right after it. */
  readonly unit: string;
}

const LARGER: Readonly<Record<string, string>> = { g: "kg", ml: "l" };

export function large(units: Units, kind: Kind, value: number): LargeNumber {
  const unit = units.name(kind);
  const larger = LARGER[unit];
  const shown = units.shown(kind, value);
  return larger && Math.round(shown) >= 1000
    ? { number: (shown / 1000).toFixed(1), unit: larger }
    : { number: units.number(kind, value), unit };
}
export const writtenLarge = (units: Units, kind: Kind, value: number): string => {
  const { number, unit } = large(units, kind, value);
  return number + unit;
};
