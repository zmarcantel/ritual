// The milks, and how fast each heats up.

import { within, type Range } from "../components/range.ts";
import { FIRST_STEAM } from "./steaming.ts";
import { density, DENSITIES, USUAL_MILK, type Density } from "./units.ts";
import { type Parts, readList } from "./kept.ts";

export interface Milk {
  readonly id: string;
  readonly name: string;
  /** How hot it should get, in °C. */
  readonly target: number;
  /** How warm it usually is before steaming, in °C. */
  readonly start: number;
  /** Seconds for each gram and each degree. */
  readonly pace: number;
  /** Of the steam, in ml/s and °C. */
  readonly flow: number;
  readonly temperature: number;
  readonly density: Density;
  /** How long it was really steamed the last times, newest last, where 1 is as long as it should have been. */
  readonly stops?: readonly number[] | undefined;
  /** What the steam was at when somebody measured the pace. Without it, the pace is an estimate. */
  readonly calibratedAt?: { readonly flow: number; readonly temperature: number } | undefined;
}

export const MILK_TARGETS: Range = { min: 40, max: 70, step: 1 };
export const FROM_THE_FRIDGE = 4;
export const START_TEMPERATURES: Range = { min: 0, max: 25, step: 1 };
/** So many of the last times count when somebody keeps stopping early or late. */
export const STOPS_KEPT = 5;
/** An estimate, until it's measured: 0.19s for each gram, from the fridge to 60°. */
const USUAL_PACE = 0.19 / (60 - FROM_THE_FRIDGE);

const milk = (id: string, name: string, target: number): Milk => ({
  id,
  name,
  target,
  start: FROM_THE_FRIDGE,
  pace: USUAL_PACE,
  ...FIRST_STEAM,
  density: USUAL_MILK,
});
const WHOLE = milk("whole", "Whole", 60);

export interface Milks {
  readonly chosen: string;
  /** What a drink starts with after a break. */
  readonly usual: string;
  readonly all: readonly Milk[];
}
export const FIRST_MILKS: Milks = {
  chosen: WHOLE.id,
  usual: WHOLE.id,
  all: [WHOLE, milk("skim", "Skim", 60), milk("oat", "Oat", 57), milk("almond", "Almond", 53)],
};

export function chosenMilk({ all, chosen, usual }: Milks): Milk {
  const called = (wanted: string) => all.find(({ id }) => id === wanted);
  return called(chosen) ?? called(usual) ?? all[0] ?? WHOLE;
}

/** With one of them changed. */
export const withMilk = (milks: Milks, id: string, part: Partial<Milk>): Milks => ({
  ...milks,
  all: milks.all.map((each) => (each.id === id ? { ...each, ...part } : each)),
});

/** Whether its time is still the one that every milk begins with. Somebody who changed it by hand has their own. */
export const isEstimate = ({ calibratedAt, pace }: Milk): boolean =>
  calibratedAt === undefined && Math.abs(pace - USUAL_PACE) < USUAL_PACE / 1000;

export const secondsPerGram = ({ pace, target, start }: Milk): number => pace * (target - start);
export const paceOf = (perGram: number, { target, start }: Milk): number => perGram / (target - start);

export function readMilks(kept: Parts): Milks {
  const all = readList(kept.all, readMilk) ?? FIRST_MILKS.all;
  const known = (id: unknown) => all.find((each) => each.id === id)?.id;
  const usual = known(kept.usual) ?? all[0]?.id ?? WHOLE.id;
  return { all, usual, chosen: known(kept.chosen) ?? usual };
}

function readMilk(kept: Parts): Milk | undefined {
  const { id, name, calibratedAt, stops } = kept;
  if (typeof id !== "string" || typeof name !== "string") return undefined;
  const number = (value: unknown, otherwise: number) => (typeof value === "number" && value > 0 ? value : otherwise);
  const at = calibratedAt as Partial<Record<string, unknown>> | undefined;
  return {
    id,
    name,
    target: number(kept.target, WHOLE.target),
    start: within(START_TEMPERATURES, typeof kept.start === "number" ? kept.start : FROM_THE_FRIDGE),
    pace: number(kept.pace, WHOLE.pace),
    flow: number(kept.flow, WHOLE.flow),
    temperature: number(kept.temperature, WHOLE.temperature),
    density: density(within(DENSITIES, number(kept.density, WHOLE.density))),
    ...(Array.isArray(stops) ? { stops: stops.filter((stop) => number(stop, 0) > 0).slice(-STOPS_KEPT) } : {}),
    ...(typeof at?.flow === "number" && typeof at.temperature === "number"
      ? { calibratedAt: { flow: at.flow, temperature: at.temperature } }
      : {}),
  };
}
