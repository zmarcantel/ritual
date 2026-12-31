// Where everything on a shot's chart goes. It has no colors or elements in it, so it can be tested by itself.

export interface ChartSample {
  readonly seconds: number;
  readonly pressure: number;
  readonly flow: number;
  readonly weight: number | undefined;
}

export interface ChartShot {
  readonly samples: readonly ChartSample[];
  /** The weight's line reaches `TARGET_AT` at this weight, in grams. */
  readonly targetYield: number | undefined;
  /** How long the water ran, if that's known better than from its samples. */
  readonly seconds?: number;
}

export type LineName = "pressure" | "flow" | "weight";

/** Where the lines are drawn. Around it, there's room for the scales and the names. */
export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** How much each axis goes up to. */
  readonly seconds: number;
  readonly units: number;
}

const LEFT = 44;
const RIGHT = 74;
const TOP = 10;
const BOTTOM = 26;
/** The usual shot fits in this, with room for the names at the end of the lines. */
const SECONDS = 32;
const ROOM_FOR_NAMES = 3;
const LONGER_BY = 10;
const USUAL_UNITS = 10;
const HIGH_UNITS = 13;
/** Where the weight's line is at the target yield, on the scale of the pressure. Not at a line of the grid, or it couldn't be told from that. */
export const TARGET_AT = 8.1;
/** For a shot without a target. */
const USUAL_YIELD = 36;
const NAMES_APART = 20;

const lengthOf = (shot: ChartShot | undefined) => shot?.samples[shot.samples.length - 1]?.seconds ?? 0;
/** When its water stopped. */
export const endOf = (shot: ChartShot): number => shot.seconds ?? lengthOf(shot);

/**
 * It fits both shots. While one pours, it only changes when there's no more room, and then at once by a lot: an axis that keeps
 * moving makes every line look as if it's changing.
 */
export function areaFor(width: number, height: number, shots: readonly (ChartShot | undefined)[]): Area {
  let seconds = Math.max(SECONDS, lengthOf(shots[0]) + ROOM_FOR_NAMES);
  for (const shot of shots.slice(1)) while (lengthOf(shot) + ROOM_FOR_NAMES > seconds) seconds += LONGER_BY;
  const isHigh = shots.some((shot) =>
    shot?.samples.some(({ pressure, flow }) => Math.max(pressure, flow) > USUAL_UNITS),
  );
  const units = isHigh ? HIGH_UNITS : USUAL_UNITS;
  return { left: LEFT, right: width - RIGHT, top: TOP, bottom: height - BOTTOM, seconds, units };
}

export const xAt = (area: Area, seconds: number) => area.left + ((area.right - area.left) * seconds) / area.seconds;
export const secondsAt = (area: Area, x: number) => ((x - area.left) * area.seconds) / (area.right - area.left);
/** How far a sample may be from a moment to say something about it, in seconds. */
const NEAR = 0.5;
/** Where the sample is that's nearest to a moment. `undefined` if the shot had ended by then, or hadn't begun. */
export function nearestTo({ samples }: ChartShot, seconds: number): number | undefined {
  let best: number | undefined;
  for (const [index, sample] of samples.entries()) {
    const isNearer = (than: number) => Math.abs(sample.seconds - seconds) < Math.abs(samples[than]!.seconds - seconds);
    if (best === undefined || isNearer(best)) best = index;
  }
  return best !== undefined && Math.abs(samples[best]!.seconds - seconds) <= NEAR ? best : undefined;
}
/** Where a line is at a sample. */
export function heightOf(area: Area, name: LineName, sample: ChartSample, shot: ChartShot): number | undefined {
  const value = valueOf(name, sample, shot);
  return value === undefined ? undefined : yAt(area, value);
}
export const yAt = (area: Area, value: number) =>
  area.bottom - ((area.bottom - area.top) * Math.min(area.units, Math.max(0, value))) / area.units;

function valueOf(name: LineName, sample: ChartSample, shot: ChartShot): number | undefined {
  if (name !== "weight") return sample[name];
  return sample.weight === undefined ? undefined : (sample.weight / (shot.targetYield || USUAL_YIELD)) * TARGET_AT;
}

/** The line as an SVG path. Where nothing was measured, there's a gap. */
export function lineOf(area: Area, name: LineName, shot: ChartShot): string {
  let path = "";
  let isDrawing = false;
  for (const sample of shot.samples) {
    const value = valueOf(name, sample, shot);
    if (value !== undefined) {
      const point = `${xAt(area, sample.seconds).toFixed(1)} ${yAt(area, value).toFixed(1)}`;
      path += (isDrawing ? "L" : "M") + point;
    }
    isDrawing = value !== undefined;
  }
  return path;
}

export interface NamePlace {
  readonly name: LineName;
  readonly x: number;
  readonly y: number;
}

/** A name stands at the end of its line, so that no legend is needed. They're moved up where they'd overlap. */
export function namePlaces(area: Area, shot: ChartShot): readonly NamePlace[] {
  const last = shot.samples[shot.samples.length - 1];
  if (!last) return [];
  const names: readonly LineName[] = ["weight", "flow", "pressure"];
  const x = xAt(area, last.seconds) + 8;
  const lowestFirst = names
    .flatMap((name) => {
      const value = valueOf(name, last, shot);
      return value === undefined ? [] : [{ name, x, y: yAt(area, value) + 5 }];
    })
    .sort((a, b) => b.y - a.y);
  let below = Number.POSITIVE_INFINITY;
  return lowestFirst.map((place) => {
    below = Math.min(place.y, below - NAMES_APART);
    return { ...place, y: below };
  });
}

/** Every third, up to the top: 0, 3, 6 and 9. */
export const unitMarks = (area: Area): readonly number[] => every(3, area.units);
/** Every ten seconds, without the 0. */
export const secondMarks = (area: Area): readonly number[] => every(10, area.seconds - 1).slice(1);

const every = (step: number, upTo: number) =>
  Array.from({ length: Math.floor(upTo / step) + 1 }, (_, index) => index * step);
