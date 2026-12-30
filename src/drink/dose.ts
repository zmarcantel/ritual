/** How what's on the scale compares with the dose. */
export type DoseFit =
  /** Below it, because nobody can tell too little from what's still going in. */
  | "filling"
  | "right"
  | "over"
  /** A cup that nobody has zeroed yet, and not beans. */
  | "somethingElse";

/** In grams, and not as a part of the dose, because what's too much is a bean or two for any of them. */
const NEAR = 0.1;
/** With this part of the dose more than it, it can't be beans. */
const SOMETHING_ELSE = 0.5;

/** `near` is how far from the target is still right. */
export function doseFit(weight: number, dose: number, near = NEAR): DoseFit {
  // As it's shown, so that a color never disagrees with its number.
  const by = Math.round((weight - dose) * 10) / 10;
  if (by > dose * SOMETHING_ELSE) return "somethingElse";
  if (by > near) return "over";
  return by >= -near ? "right" : "filling";
}

/**
 * How much of its band a dose fills, from 0 to 1. The last grams take more room than the others, so that a single bean is seen, and
 * it gets there on one smooth curve.
 */
export function doseFilled(weight: number, dose: number): number {
  const part = Math.max(0, Math.min(1, weight / dose));
  return 0.82 * part + 0.18 * part ** 8;
}

/** At this part of the dose too much, all of the spill shows. */
const ALL_OVER = 0.06;

/** How much of the spill shows, from 0 to 1. */
export const doseSpilled = (weight: number, dose: number): number =>
  Math.max(0, Math.min(1, (weight - dose) / (dose * ALL_OVER)));
