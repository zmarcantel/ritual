// A gram of milk isn't a milliliter, so each is a type of its own. Only the functions here make them.

import type { Range } from "../components/range.ts";

declare const unit: unique symbol;
type Measure<Unit extends string> = number & { readonly [unit]: Unit };

export type Grams = Measure<"g">;
export type Milliliters = Measure<"ml">;
/** In g for each ml. */
export type Density = Measure<"g/ml">;

export const grams = (value: number): Grams => value as Grams;
export const milliliters = (value: number): Milliliters => value as Milliliters;
export const density = (value: number): Density => value as Density;

export const WATER = density(1);
/** From the fridge. Whole, skim, oat and soy are all within 0.01 of it, and thin nut milks about 0.03 below. */
export const USUAL_MILK = density(1.03);
export const DENSITIES: Range = { min: 0.95, max: 1.1, step: 0.01 };

export const weightOf = (volume: Milliliters, of: Density): Grams => grams(volume * of);
export const volumeOfWeight = (weight: Grams, of: Density): Milliliters => milliliters(weight / of);
