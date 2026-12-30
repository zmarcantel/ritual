// Numbers as somebody types them.

import type { Range } from "./range.ts";

/** What was typed, or `undefined` if that's no number. */
export function readNumber(text: string): number | undefined {
  // Some languages have a comma on the number keys, and a minus is written "−" here.
  const value = Number.parseFloat(text.replace(",", ".").replace("−", "-"));
  return Number.isFinite(value) ? value : undefined;
}

/** The nearest that's allowed. Steps larger than 1 are only for minus and plus: whoever types 132g means it. */
export function nearest({ min, max, step }: Range, value: number): number {
  const unit = Math.min(step, 1);
  const rounded = Math.round((value - min) / unit) * unit + min;
  return Number(Math.min(max, Math.max(min, rounded)).toFixed(3));
}

/** In em, in the weight that numbers have here. */
const DIGIT = 0.62;
const POINT = 0.3;

/** How wide a number is, in em, because a field doesn't take the width of what's in it. */
export const widthIn = (text: string): number =>
  Array.from(text).reduce((sum, letter) => sum + (/[.,:]/.test(letter) ? POINT : DIGIT), 0);

/** As long as the longest value that can be typed, such as "25.0". A field is that wide, and takes no more letters. */
export function longestIn({ min, max, step }: Range): string {
  // "18.5" has two more than "18", also where the largest is a whole number.
  const decimals = String(step).split(".")[1]?.length ?? 0;
  const [least, most] = [min, max].map((end) => String(Math.trunc(end))) as [string, string];
  const whole = least.length > most.length ? least : most;
  return decimals > 0 ? `${whole}.${"0".repeat(decimals)}` : whole;
}
