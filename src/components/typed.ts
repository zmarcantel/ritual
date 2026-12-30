// Numbers as somebody types them.

import type { Range } from "./range.ts";

/** What's typed: a number, minutes and seconds as "2:30", or a time of day. */
export type TypedAs = "number" | "minutes" | "timeOfDay";

interface Way {
  readonly text: (value: number) => string;
  readonly read: (text: string) => number | undefined;
}

const two = (value: number) => String(value).padStart(2, "0");
const parsed = (text: string): number | undefined => {
  // Some languages have a comma on the number keys, and a minus is written "−" here.
  const value = Number.parseFloat(text.replace(",", ".").replace("−", "-"));
  return Number.isFinite(value) ? value : undefined;
};

export const WAYS: Readonly<Record<TypedAs, Way>> = {
  number: { text: String, read: parsed },
  /** In seconds. */
  minutes: {
    text: (value) => `${Math.floor(value / 60)}:${two(value % 60)}`,
    read(text) {
      // Number keys may not have a colon, so "2.30" is the same. "2.5" is two and a half.
      const [, minutes, seconds] = /^\s*(\d+)[:.,](\d\d)\s*$/.exec(text) ?? [];
      if (minutes !== undefined && seconds !== undefined) return Number(minutes) * 60 + Number(seconds);
      const value = parsed(text);
      return value === undefined ? undefined : value * 60;
    },
  },
  /** In minutes since midnight. The browser has a field for it, which always says "06:30". */
  timeOfDay: {
    text: (value) => `${two(Math.floor(value / 60))}:${two(value % 60)}`,
    read(text) {
      const [, hours, minutes] = /^(\d\d):(\d\d)/.exec(text) ?? [];
      return hours === undefined ? undefined : Number(hours) * 60 + Number(minutes);
    },
  },
};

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
export function longestIn({ min, max, step }: Range, typedAs: TypedAs): string {
  // "18.5" has two more than "18", also where the largest is a whole number.
  const decimals = typedAs === "number" ? (String(step).split(".")[1]?.length ?? 0) : 0;
  const [least, most] = [min, max].map((end) => WAYS[typedAs].text(Math.trunc(end))) as [string, string];
  const whole = least.length > most.length ? least : most;
  return decimals > 0 ? `${whole}.${"0".repeat(decimals)}` : whole;
}
