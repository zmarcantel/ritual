// What's on each wheel, for the kinds of time that Ritual has.

/** Seconds only, minutes and seconds, or a time of day in minutes since midnight. */
export type WheelKind = "seconds" | "duration" | "timeOfDay";

/** One wheel. The value is that of all wheels together. */
export interface WheelPart {
  /** For a screen reader. */
  readonly label: string;
  /** Beside the wheel. */
  readonly unit?: string;
  readonly items: readonly string[];
  /** Which one it's at. */
  readonly of: (value: number) => number;
  /** The value once this wheel is at that one. The other wheels stay. */
  readonly to: (value: number, index: number) => number;
}

interface Ends {
  readonly min: number;
  readonly max: number;
}

/** For seconds beside minutes, and for minutes beside hours. */
const STEP = 5;
const NOON = 12 * 60;
const two = (value: number) => String(value).padStart(2, "0");
const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);

/** From 0 to 55. Something in between, such as 32, is at the one below it until somebody turns it. */
const inFives = (label: string, unit?: string): WheelPart => ({
  label,
  ...(unit === undefined ? {} : { unit }),
  items: upTo(60 / STEP).map((index) => two(index * STEP)),
  of: (value) => Math.floor((value % 60) / STEP),
  to: (value, index) => value - (value % 60) + index * STEP,
});

export function wheelsFor(kind: WheelKind, { min, max }: Ends, is12Hour: boolean): readonly WheelPart[] {
  switch (kind) {
    case "seconds":
      return [
        {
          label: "Seconds",
          unit: "s",
          items: upTo(max - min + 1).map((index) => String(min + index)),
          of: (value) => Math.round(value) - min,
          to: (_, index) => min + index,
        },
      ];
    case "duration":
      return [
        {
          label: "Minutes",
          unit: "min",
          items: upTo(Math.floor(max / 60) + 1).map(String),
          of: (value) => Math.floor(value / 60),
          to: (value, index) => index * 60 + (value % 60),
        },
        inFives("Seconds", "s"),
      ];
    case "timeOfDay":
      if (!is12Hour) {
        const hours: WheelPart = {
          label: "Hour",
          unit: ":",
          items: upTo(24).map(String),
          of: (value) => Math.floor(value / 60),
          to: (value, index) => index * 60 + (value % 60),
        };
        return [hours, inFives("Minute")];
      }
      return [
        {
          label: "Hour",
          unit: ":",
          // As on a clock: 12 comes before 1.
          items: upTo(12).map((hour) => String(hour || 12)),
          of: (value) => Math.floor((value % NOON) / 60),
          to: (value, index) => (value < NOON ? 0 : NOON) + index * 60 + (value % 60),
        },
        inFives("Minute"),
        {
          label: "AM or PM",
          items: ["AM", "PM"],
          of: (value) => (value < NOON ? 0 : 1),
          to: (value, index) => (value % NOON) + index * NOON,
        },
      ];
  }
}
