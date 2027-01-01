import type { Parts } from "./kept.ts";

/** What a list of coffees can go by. */
export const COFFEE_SORTS = [
  "roaster",
  "name",
  "lastBrewed",
  "mostBrewed",
  "bestRated",
  "roastDate",
  "leastLeft",
] as const;
export type CoffeeSort = (typeof COFFEE_SORTS)[number];

/** The order stays until somebody changes it. Filters don't, or a coffee could be missing tomorrow and nobody would know why. */
export interface CoffeeOrder {
  readonly sort: CoffeeSort;
}
export const USUAL_ORDER: CoffeeOrder = { sort: "roaster" };

export const readCoffeeOrder = ({ sort }: Parts, initial: CoffeeOrder): CoffeeOrder => ({
  sort: COFFEE_SORTS.find((each) => each === sort) ?? initial.sort,
});
