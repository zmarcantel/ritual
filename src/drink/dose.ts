/** How the beans on the scale compare with the dose. */
export type DoseFit = "filling" | "right" | "over" | "tooFar";

/** Parts of the dose. Tighter than for milk, because less than half a gram already changes a shot. */
const NEAR = 0.01;
const TOO_FAR = 0.05;
/** With this much more than the dose, it's a cup that nobody has zeroed yet, and not beans. */
const SOMETHING_ELSE = 0.5;

/** Below the dose it's always "filling", because nobody can tell that from beans that are still going in. */
export function doseFit(weight: number, dose: number): DoseFit {
  // As it's shown, so that a color never disagrees with its number.
  const by = Math.round((weight - dose) * 10) / 10;
  if (by > dose * SOMETHING_ELSE) return "filling";
  if (by > dose * TOO_FAR) return "tooFar";
  if (by > dose * NEAR) return "over";
  return by >= -dose * NEAR ? "right" : "filling";
}
