// Whether somebody weighed the beans and took them to the grinder, worked out from the scale's readings alone.

import type { Steady } from "./weighing.ts";

/** Less than this, and the empty cup that was zeroed is gone. A scale can be a little below 0 by itself. */
const GONE = -5;
/** How long something has to stay the same before it counts, in ms. */
const SURE_MS = 1_000;
/** This much from the dose still counts as the dose. */
const NEARLY = 0.2;

export type Beans =
  /** Not all there yet, or never on the scale. */
  | "waiting"
  /** About the dose, and nobody's hand on it. */
  | "weighed"
  /** The cup was lifted with them in it. */
  | "taken";

export const isAboutDose = (weight: number, dose: number): boolean => Math.abs(weight / dose - 1) <= NEARLY;

/** What it is now, given what it was. */
export function watchBeans(before: Beans, { weight, forMs }: Steady, dose: number): Beans {
  if (before === "taken" || forMs < SURE_MS) return before;
  if (before === "weighed" && weight < GONE) return "taken";
  // Tipped out, or taken back out, with the cup still there. Lifting it means nothing then.
  return isAboutDose(weight, dose) ? "weighed" : "waiting";
}
