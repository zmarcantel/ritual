/** What a number is counted in. "none" is for what has no unit, such as grind, because every grinder counts in its own way. */
export type Unit = "g" | "s" | "ml" | "oz" | "ml/s" | "bar" | "mm" | "°" | "%" | "none";

/** A number with what it's counted in, so that one is never shown without the other. */
export interface Quantity {
  readonly value: number;
  readonly unit: Unit;
}

/** The unit as it's written, right after the number. */
export const unitText = (unit: Unit): string => (unit === "none" ? "" : unit);

/** A number that somebody set: 18, and not 18.0, but 18.1. */
export function settledNumber(value: number): string {
  return String(Number(value.toFixed(1)));
}

/** "18g" or "93°", for something that was set or is over. */
export function written({ value, unit }: Quantity): string {
  return settledNumber(value) + unitText(unit);
}

/** A number that's being measured. It keeps its decimals, so that its width doesn't jump about. */
export function liveNumber(value: number, decimals: 0 | 1 = 1): string {
  const text = value.toFixed(decimals);
  // Rounding makes -0.04 into "-0.0".
  return (Number(text) === 0 ? text.replace("-", "") : text).replace("-", "−");
}
