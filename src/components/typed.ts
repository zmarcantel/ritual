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
