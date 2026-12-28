/** How the beans on the scale compare with the dose. */
export type DoseFit = "filling" | "right" | "over" | "tooFar";

/** In grams, and not as a part of the dose, because what's too much is a bean or two for any of them. */
const NEAR = 0.1;
const TOO_FAR = 0.2;
/** With this part of the dose more than it, it's a cup that nobody has zeroed yet, and not beans. */
const SOMETHING_ELSE = 0.5;

/** Below the dose it's always "filling", because nobody can tell that from beans that are still going in. */
export function doseFit(weight: number, dose: number): DoseFit {
  // As it's shown, so that a color never disagrees with its number.
  const by = Math.round((weight - dose) * 10) / 10;
  if (by > dose * SOMETHING_ELSE) return "filling";
  if (by > TOO_FAR) return "tooFar";
  if (by > NEAR) return "over";
  return by >= -NEAR ? "right" : "filling";
}
