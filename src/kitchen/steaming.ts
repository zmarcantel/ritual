// How long to steam, and when it stops. The guide's page on how it behaves has the rules.

import { within, type Range } from "../components/range.ts";
import { grams, volumeOfWeight, weightOf, USUAL_MILK, type Density, type Grams } from "./units.ts";

export const STEAM_TIMES: Range = { min: 5, max: 90, step: 1 };
export const EXTRA_TIMES: Range = { min: 0, max: 20, step: 1 };
export const STEAM_FLOWS: Range = { min: 0.4, max: 2.5, step: 0.1 };
/** Below 135°, Decaid turns steam off without saying so. */
export const STEAM_TEMPERATURES: Range = { min: 135, max: 170, step: 1 };

/**
 * What steam starts with, until somebody changes it. Decent recommends 0.8ml/s for a DE1PRO and a DE1XL, and 160° to 165°,
 * because cooler steam is wetter.
 */
export const FIRST_STEAM = { flow: 0.8, temperature: 160 } as const;

/** The machine takes no more, because it's one byte. */
const LONGEST = 255;

/** What a tap on Steam makes. */
export interface SteamSettings {
  readonly seconds: number;
  readonly flow: number;
  readonly temperature: number;
}

export interface SteamOptions {
  /** The extra time, as a part of the time. */
  readonly extraPart: number;
  /** If not, somebody stops it, and the machine only does after far too long. */
  readonly stopsItself: boolean;
  /** Whether the milk is weighed, and the time follows what's really in the pitcher. */
  readonly weighsMilk: boolean;
  readonly fitsTime: boolean;
  /**
   * Less milk than this is too shallow to steam well in this pitcher. It only warns. 0 for none. How deep milk is goes by its
   * volume, so this is for a milk of the usual density, and `leastFor` has it for another.
   */
  readonly leastMilk: Grams;
}
export const STEAM_OPTIONS: SteamOptions = {
  extraPart: 1 / 6,
  stopsItself: true,
  weighsMilk: true,
  fitsTime: true,
  // 155ml. Enough for nearly any pitcher of 350ml, and for many of 450ml.
  leastMilk: grams(160),
};
export const LEAST_MILKS: Range = { min: 0, max: 300, step: 5 };

const sameVolume = (weight: Grams, from: Density, to: Density) => weightOf(volumeOfWeight(weight, from), to);
/** The least of a milk with this density, in whole grams, as it's shown. */
export const leastFor = ({ leastMilk }: SteamOptions, of: Density): Grams =>
  grams(Math.round(sameVolume(leastMilk, USUAL_MILK, of)));
/** What to keep as `leastMilk` when it should be `weight` of a milk with this density. */
export const asLeast = (weight: Grams, of: Density): Grams => sameVolume(weight, of, USUAL_MILK);

export const extraTime = (seconds: number, { extraPart }: SteamOptions): number =>
  within(EXTRA_TIMES, seconds * extraPart);

/** After how long the machine stops. */
export function stopsAt(seconds: number, options: SteamOptions): number {
  const end = options.stopsItself ? seconds + extraTime(seconds, options) : Math.max(120, seconds * 3);
  return Math.min(LONGEST, end);
}

/** How steaming is going. Everything is in whole seconds, as the timer counts them. */
export type Timing =
  | { readonly type: "soon"; readonly left: number }
  /** Somebody has to put a finger on Stop: "Stop in 3". */
  | { readonly type: "getReady"; readonly in: number }
  /** A second to either side of the target, because nobody stops it to the second. */
  | { readonly type: "now" }
  | { readonly type: "over"; readonly by: number };

/** Either side of the target, in s. */
export const WINDOW = 1;
const COUNTS_DOWN = 3;

export function timingOf(seconds: number, target: number): Timing {
  const left = target - Math.floor(seconds);
  if (left < -WINDOW) return { type: "over", by: -left };
  if (left <= WINDOW) return { type: "now" };
  return left <= WINDOW + COUNTS_DOWN ? { type: "getReady", in: left - WINDOW } : { type: "soon", left };
}
