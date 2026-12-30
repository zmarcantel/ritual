// The mugs, and how much water goes in each.

import { type Parts, readList } from "./kept.ts";
import { milliliters, type Milliliters } from "./units.ts";
import type { Units } from "../components/units.ts";
import { toMl, type VolumeUnit } from "./volume.ts";

export const MUG_SHAPES = ["espresso", "short", "medium", "tall", "large", "glass", "travel", "teapot"] as const;
export type MugShape = (typeof MUG_SHAPES)[number];
export const MUG_NAMES: Readonly<Record<MugShape, string>> = {
  espresso: "Espresso Cup",
  short: "Short",
  medium: "Medium",
  tall: "Tall",
  large: "Large",
  glass: "Glass",
  travel: "Travel Mug",
  teapot: "Teapot",
};

/** One that everybody knows, by what it holds to the brim, which is how mugs are sold. */
export interface StandardMug {
  readonly type: "standard";
  readonly id: string;
  readonly shape: MugShape;
  readonly holds: Readonly<Record<VolumeUnit, number>>;
}
/** Somebody's own. They say what to pour. */
export interface OwnMug {
  readonly type: "own";
  readonly id: string;
  readonly shape: MugShape;
  /** Empty if it's only known by its size. */
  readonly name: string;
  readonly pours: Milliliters;
}
export type Mug = StandardMug | OwnMug;

const standard = (shape: MugShape, oz: number, ml: number): StandardMug => ({
  type: "standard",
  id: shape,
  shape,
  holds: { oz, ml },
});
const SHORT = standard("short", 8, 240);
export const STANDARD_MUGS: readonly StandardMug[] = [
  SHORT,
  standard("medium", 10, 300),
  standard("tall", 12, 350),
  standard("large", 16, 475),
];

export interface Mugs {
  readonly chosen: string;
  readonly own: readonly OwnMug[];
}
export const NO_MUGS: Mugs = { chosen: SHORT.id, own: [] };

export const allMugs = ({ own }: Mugs): readonly Mug[] => [...STANDARD_MUGS, ...own];
export const chosenMug = (mugs: Mugs): Mug => allMugs(mugs).find(({ id }) => id === mugs.chosen) ?? SHORT;

/** How much water goes in. A mug isn't filled to its brim: four fifths of it, to the nearest half ounce or 10ml. */
export function pourFor(mug: Mug, unit: VolumeUnit): Milliliters {
  if (mug.type === "own") return mug.pours;
  const step = unit === "oz" ? 0.5 : 10;
  return toMl(Math.round((mug.holds[unit] * 0.8) / step) * step, unit);
}

/** "8oz", or "Grandma's". */
export function mugName(mug: Mug, units: Units): string {
  const { water: unit } = units.now;
  if (mug.type === "standard") return `${mug.holds[unit]}${unit}`;
  return mug.name || units.written("water", mug.pours);
}

export function readMugs(kept: Parts): Mugs {
  const chosen = typeof kept.chosen === "string" ? kept.chosen : NO_MUGS.chosen;
  return { chosen, own: readList(kept.own, readOwnMug) ?? [] };
}

const isShape = (value: unknown): value is MugShape => MUG_SHAPES.some((shape) => shape === value);

function readOwnMug({ id, shape, name, pours }: Parts): OwnMug | undefined {
  if (typeof id !== "string" || typeof pours !== "number") return undefined;
  return {
    type: "own",
    id,
    shape: isShape(shape) ? shape : "medium",
    name: typeof name === "string" ? name : "",
    pours: milliliters(pours),
  };
}
