// Numbers as they're written. What they're counted in is in `units.ts`.

export type Decimals = 0 | 1 | 2;

/** A number that somebody set: 18, and not 18.0, but 18.1. */
export function settledNumber(value: number, decimals: Decimals = 1): string {
  return String(Number(value.toFixed(decimals)));
}

/** A number that's being measured. It keeps its decimals, so that its width doesn't jump about. */
export function liveNumber(value: number, decimals: Decimals = 1): string {
  const text = value.toFixed(decimals);
  // Rounding makes -0.04 into "-0.0".
  return (Number(text) === 0 ? text.replace("-", "") : text).replace("-", "−");
}
