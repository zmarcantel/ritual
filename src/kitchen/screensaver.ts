import type { Parts } from "./kept.ts";

/** With `off`, Ritual stays on screen. */
export const SHOWN = ["photos", "black", "off"] as const;
export const CLOCKS = ["large", "small", "off"] as const;
/** When pictures are in black and white. The night is `NIGHT`. */
export const GRAY = ["always", "night", "never"] as const;
/** In minutes. */
export const PHOTO_TIMES = [1, 10, 60] as const;

/** What's on the tablet while the machine sleeps. */
export interface Screensaver {
  /** Without any photos, it's black either way. */
  readonly shows: (typeof SHOWN)[number];
  /** With what else there is to say, such as when it wakes. */
  readonly clock: (typeof CLOCKS)[number];
  readonly gray: (typeof GRAY)[number];
  readonly photoTime: (typeof PHOTO_TIMES)[number];
  /** In percent. `AS_THE_TABLET_WANTS` is not dimmed, and 0 is as dark as the tablet goes, which on some is still easy to read. */
  readonly brightnessByDay: number;
  readonly brightnessAtNight: number;
}

export const FIRST_SCREENSAVER: Screensaver = {
  shows: "photos",
  clock: "large",
  gray: "night",
  photoTime: 10,
  brightnessByDay: 40,
  brightnessAtNight: 0,
};

export function readScreensaver(kept: Parts, initial: Screensaver): Screensaver {
  const oneOf = <T>(all: readonly T[], value: unknown, otherwise: T) => all.find((each) => each === value) ?? otherwise;
  return {
    shows: oneOf(SHOWN, kept.shows, initial.shows),
    clock: oneOf(CLOCKS, kept.clock, initial.clock),
    gray: oneOf(GRAY, kept.gray, initial.gray),
    photoTime: oneOf(PHOTO_TIMES, kept.photoTime, initial.photoTime),
    brightnessByDay: readBrightness(kept.brightnessByDay, initial.brightnessByDay),
    brightnessAtNight: readBrightness(kept.brightnessAtNight, initial.brightnessAtNight),
  };
}

/** In percent. */
export function readBrightness(value: unknown, otherwise: number): number {
  return typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : otherwise;
}

/** From 21:00 to 7:00, by the tablet's clock. */
export const NIGHT = { from: 21, to: 7 } as const;
export const isNight = (now: Date): boolean => now.getHours() >= NIGHT.from || now.getHours() < NIGHT.to;
export const isGray = ({ gray }: Screensaver, now: Date): boolean =>
  gray === "always" || (gray === "night" && isNight(now));
