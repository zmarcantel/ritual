// What hot water is for, and how much leaf it needs.

import { settledNumber } from "../components/quantity.ts";
import type { Range } from "../components/range.ts";
import { type Parts, readList } from "./kept.ts";
import { milliliters, type Milliliters } from "./units.ts";
import { toMl } from "./volume.ts";

export const LEAVES = ["none", "bag", "loose", "powder"] as const;
export type Leaf = (typeof LEAVES)[number];
export const LEAF_NAMES: Readonly<Record<Leaf, string>> = {
  none: "No leaf",
  bag: "Tea bags",
  loose: "Loose",
  powder: "Powder",
};

export interface Tea {
  readonly id: string;
  readonly name: string;
  readonly temperature: number;
  /** In ml/s. */
  readonly flow: number;
  readonly leaf: Leaf;
  /** How long it steeps, in seconds. It's the same for every mug, and the leaf isn't. */
  readonly steeps: number;
  /** For loose leaf and powder, in g for 100ml. */
  readonly grams: number;
  /** How much one bag makes, at most. */
  readonly bagMakes: Milliliters;
  /** Somebody added it, so it can go again. */
  readonly isOwn: boolean;
}

export const WATER_TEMPERATURES: Range = { min: 60, max: 98, step: 1 };
export const WATER_FLOWS: Range = { min: 2, max: 10, step: 0.5 };
export const STEEP_TIMES: Range = { min: 0, max: 900, step: 15 };
export const LEAF_GRAMS: Range = { min: 0.5, max: 20, step: 0.5 };

type Differs = Pick<Tea, "id" | "name" | "temperature" | "leaf" | "steeps"> & Partial<Tea>;
const tea = (differs: Differs): Tea => ({ flow: 8, grams: 1, bagMakes: toMl(12, "oz"), isOwn: false, ...differs });

const GREEN = tea({ id: "green", name: "Green Tea", temperature: 80, leaf: "bag", steeps: 120 });
export const FIRST_TEAS: readonly Tea[] = [
  tea({ id: "water", name: "Just Water", temperature: 90, leaf: "none", steeps: 0 }),
  GREEN,
  tea({ id: "black", name: "Black Tea", temperature: 98, leaf: "bag", steeps: 240 }),
  tea({ id: "herbal", name: "Herbal Tea", temperature: 98, leaf: "bag", steeps: 300 }),
  tea({ id: "cocoa", name: "Cocoa", temperature: 85, leaf: "powder", steeps: 0, grams: 10 }),
];

export interface Teas {
  readonly chosen: string;
  readonly all: readonly Tea[];
}
export const NO_TEAS: Teas = { chosen: GREEN.id, all: FIRST_TEAS };

export const chosenTea = ({ all, chosen }: Teas): Tea => all.find(({ id }) => id === chosen) ?? all[0] ?? GREEN;

/** Powder dissolves, so there's nothing to take out. */
export const canSteep = ({ leaf }: Tea): boolean => leaf === "bag" || leaf === "loose";

export type LeafAmount =
  | { readonly type: "none" }
  | { readonly type: "bags"; readonly count: number }
  | { readonly type: "grams"; readonly grams: number };

export function leafFor({ leaf, bagMakes, grams }: Tea, ml: Milliliters): LeafAmount {
  if (leaf === "none") return { type: "none" };
  // A mug that's a drop more than one bag makes doesn't take two.
  if (leaf === "bag") return { type: "bags", count: Math.max(1, Math.ceil((ml - 1) / bagMakes)) };
  return { type: "grams", grams: Number(((ml * grams) / 100).toFixed(1)) };
}

export const writtenBags = (count: number): string => `${settledNumber(count)} tea bag${count > 1 ? "s" : ""}`;

/** "2:00". */
export function clockTime(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function readTeas(kept: Parts): Teas {
  const all = readList(kept.all, readTea);
  if (!all) return NO_TEAS;
  // One that a newer Ritual comes with isn't in what an older one kept.
  const isMissing = ({ id }: Tea) => !all.some((known) => known.id === id);
  return {
    chosen: typeof kept.chosen === "string" ? kept.chosen : GREEN.id,
    all: [...all, ...FIRST_TEAS.filter(isMissing)],
  };
}

function readTea(kept: Parts): Tea | undefined {
  const { id, name, leaf } = kept;
  if (typeof id !== "string" || typeof name !== "string") return undefined;
  const first = FIRST_TEAS.find((known) => known.id === id) ?? { ...GREEN, isOwn: true };
  const number = (value: unknown, otherwise: number) => (typeof value === "number" ? value : otherwise);
  return {
    id,
    name,
    temperature: number(kept.temperature, first.temperature),
    flow: number(kept.flow, first.flow),
    leaf: LEAVES.find((known) => known === leaf) ?? first.leaf,
    steeps: number(kept.steeps, first.steeps),
    grams: number(kept.grams, first.grams),
    bagMakes: milliliters(number(kept.bagMakes, first.bagMakes)),
    isOwn: first.isOwn,
  };
}
