import { PATTERN_NAMES, type PatternName } from "../patterns/patterns.ts";
import { within, type Range } from "../components/range.ts";
import type { Parts } from "./kept.ts";

/** With `off`, Ritual stays on screen. */
export const SHOWN = ["pattern", "paintings", "photos", "link", "black", "off"] as const;
export const CLOCKS = ["large", "small", "off"] as const;
/** When pictures are in black and white. The night is Decaid's bedtime and morning. */
export const GRAY = ["always", "night", "never"] as const;
/** In minutes. */
export const PHOTO_TIMES = [1, 10, 60] as const;

/** In days. */
export const NEW_EVERY = [1, 3, 7] as const;

export const PATTERN_SPEEDS: Range = { min: 25, max: 200, step: 5 };

/** What's on the tablet while the machine sleeps. */
export interface Screensaver {
  /** Without any photos, it's black either way. */
  readonly shows: (typeof SHOWN)[number];
  /** With what else there is to say, such as when it wakes. */
  readonly clock: (typeof CLOCKS)[number];
  readonly gray: (typeof GRAY)[number];
  readonly pattern: PatternName;
  /** In percent of the pattern's own pace. */
  readonly patternSpeed: number;
  readonly photoTime: (typeof PHOTO_TIMES)[number];
  /** How long paintings and pictures from a link are kept. */
  readonly newEvery: (typeof NEW_EVERY)[number];
  /** In percent. `AS_THE_TABLET_WANTS` is not dimmed, and 0 is as dark as the tablet goes, which on some is still easy to read. */
  readonly brightnessByDay: number;
  readonly brightnessAtNight: number;
}

export const FIRST_SCREENSAVER: Screensaver = {
  shows: "photos",
  clock: "large",
  gray: "night",
  pattern: "silk",
  patternSpeed: 100,
  photoTime: 10,
  newEvery: 7,
  brightnessByDay: 40,
  brightnessAtNight: 0,
};

export function readScreensaver(kept: Parts, initial: Screensaver): Screensaver {
  const oneOf = <T>(all: readonly T[], value: unknown, otherwise: T) => all.find((each) => each === value) ?? otherwise;
  return {
    shows: oneOf(SHOWN, kept.shows, initial.shows),
    clock: oneOf(CLOCKS, kept.clock, initial.clock),
    gray: oneOf(GRAY, kept.gray, initial.gray),
    pattern: oneOf(PATTERN_NAMES, kept.pattern, initial.pattern),
    patternSpeed:
      typeof kept.patternSpeed === "number" ? within(PATTERN_SPEEDS, kept.patternSpeed) : initial.patternSpeed,
    photoTime: oneOf(PHOTO_TIMES, kept.photoTime, initial.photoTime),
    newEvery: oneOf(NEW_EVERY, kept.newEvery, initial.newEvery),
    brightnessByDay: readBrightness(kept.brightnessByDay, initial.brightnessByDay),
    brightnessAtNight: readBrightness(kept.brightnessAtNight, initial.brightnessAtNight),
  };
}

/** In percent. */
export function readBrightness(value: unknown, otherwise: number): number {
  return typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : otherwise;
}

/** In minutes since midnight, by the tablet's clock. */
export interface Night {
  readonly bedtime: number;
  readonly morning: number;
}
/** What Decaid has when nobody changed it, for as long as it hasn't answered. */
const FIRST_NIGHT: Night = { bedtime: 22 * 60, morning: 7 * 60 };
export const nightOf = ({ bedtime, morning }: Partial<Night>): Night => ({
  bedtime: bedtime ?? FIRST_NIGHT.bedtime,
  morning: morning ?? FIRST_NIGHT.morning,
});
const DAY = 24 * 60;
/** Either can be after midnight. When both are the same, there's no night. */
export function isNight(now: Date, { bedtime, morning }: Night): boolean {
  const since = (from: number, to: number) => (to - from + DAY) % DAY;
  return since(bedtime, now.getHours() * 60 + now.getMinutes()) < since(bedtime, morning);
}
export const isGray = ({ gray }: Screensaver, now: Date, night: Night): boolean =>
  gray === "always" || (gray === "night" && isNight(now, night));
