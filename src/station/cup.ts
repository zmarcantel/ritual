/**
 * In grams. The scale is at 0 with the empty cup on it, and coffee only adds to that. So further below 0 than this, the cup is off.
 */
const OFF_BELOW = -5;

/** Whether a scale that was zeroed with the cup on it says that the cup is gone. */
export const isCupOff = (weight: number): boolean => weight < OFF_BELOW;

/** In g. */
const GONE = 5;
/** Whether the scale is without the cup, given what was in that. A drip or a hand doesn't make it so much lighter. */
export const isCupGone = (weight: number, inCup: number): boolean =>
  isCupOff(weight) || weight < Math.min(inCup / 2, inCup - GONE);
