// When Ritual warns about the water in the tank, and what it has learned about how much everything takes. All of it is in millimeters
// of the tank, as the machine measures it. The guide's page on water says why.

import type { Range } from "../components/range.ts";
import { isParts, type Parts } from "./kept.ts";

export interface WaterOptions {
  /** From here down, the water turns yellow. */
  readonly warnAt: number;
  /** From here down, Ritual says so before the machine sleeps, if something will wake it, and when it wakes. */
  readonly fillAt: number;
}
export const WATER_OPTIONS: WaterOptions = { warnAt: 10, fillAt: 15 };
export const WARN_LEVELS: Range = { min: 1, max: 50, step: 1 };
/** Decaid only takes whole millimeters. */
export const BLOCK_LEVELS: Range = { min: 1, max: 30, step: 1 };

/** How much the tank went down, and what for. An older time counts for less, and a small one too. */
export interface Measured {
  readonly mm: number;
  /** Grams of dose and yield for an espresso, ml for steam and hot water, and 1 for a cleaning. */
  readonly size: number;
  readonly times: number;
}

export interface WaterUse {
  readonly espresso: Measured | undefined;
  readonly steam: Measured | undefined;
  readonly hotWater: Measured | undefined;
  readonly flush: Measured | undefined;
  /** Where the level is after somebody has filled the tank, and not how much went in. */
  readonly refill: Measured | undefined;
  /** By the title of its profile. */
  readonly cleanings: Readonly<Record<string, Measured>>;
}
export const NOTHING_MEASURED: WaterUse = {
  espresso: undefined,
  steam: undefined,
  hotWater: undefined,
  flush: undefined,
  refill: undefined,
  cleanings: {},
};

/** Fewer times than this say too little. */
export const ENOUGH_TIMES = 3;
/** How much everything from before still counts, each time that there's a new one. */
const FADES_TO = 0.8;

/** What to add a new one to. */
export type Measurable = Exclude<keyof WaterUse, "cleanings"> | { readonly cleaning: string };

export function withMeasured(use: WaterUse, what: Measurable, mm: number, size: number): WaterUse {
  const add = (before: Measured | undefined): Measured => ({
    mm: (before?.mm ?? 0) * FADES_TO + mm,
    size: (before?.size ?? 0) * FADES_TO + size,
    times: (before?.times ?? 0) + 1,
  });
  if (typeof what === "string") return { ...use, [what]: add(use[what]) };
  return { ...use, cleanings: { ...use.cleanings, [what.cleaning]: add(use.cleanings[what.cleaning]) } };
}

/** How many mm something of this size takes. `undefined` until it's been measured often enough. */
export const waterFor = (measured: Measured | undefined, size: number): number | undefined =>
  measured && measured.times >= ENOUGH_TIMES ? (measured.mm / measured.size) * size : undefined;

/** In percent. The level drifts by a few mm as the machine heats up and cools down, so anything finer would only look exact. */
const FINEST = 5;

/**
 * How full the tank is: 100 is where it usually is after a refill, and 0 is where Ritual makes nothing more. Rounded down, so that it
 * never promises more than there is. `undefined` until there were enough refills.
 */
export function percentOf(level: number, use: WaterUse, blockAt: number): number | undefined {
  const usual = waterFor(use.refill, 1);
  if (usual === undefined || usual <= blockAt) return undefined;
  const share = Math.max(0, Math.min(1, (level - blockAt) / (usual - blockAt)));
  return Math.floor((share * 100) / FINEST) * FINEST;
}

export function readWaterUse(kept: Parts): WaterUse {
  const cleanings = Object.entries(isParts(kept.cleanings) ? kept.cleanings : {})
    .map(([title, one]) => [title, readMeasured(one)] as const)
    .filter((entry): entry is [string, Measured] => entry[1] !== undefined);
  return {
    espresso: readMeasured(kept.espresso),
    steam: readMeasured(kept.steam),
    hotWater: readMeasured(kept.hotWater),
    flush: readMeasured(kept.flush),
    refill: readMeasured(kept.refill),
    cleanings: Object.fromEntries(cleanings),
  };
}

function readMeasured(kept: unknown): Measured | undefined {
  if (!isParts(kept)) return undefined;
  const { mm, size, times } = kept;
  const isMeasured = [mm, size, times].every((value) => typeof value === "number" && value > 0);
  return isMeasured ? ({ mm, size, times } as Measured) : undefined;
}
