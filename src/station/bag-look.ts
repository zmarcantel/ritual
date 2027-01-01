// What the front of a coffee's bag looks like, in a few flat shapes. An AI describes it, `BagPicture` draws it, and Decaid keeps it with the
// coffee. So it can come from an answer, or from whoever can write to Decaid, and everything here is checked before it counts.

import { isParts, type Parts } from "../kitchen/kept.ts";
import { isOneOf } from "./one-of.ts";

declare const isColor: unique symbol;
/** Such as "#1aaed8", and never anything else. */
export type Color = string & { readonly [isColor]: true };

/** Everything is in percent of the front, from its top left corner. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
export type Point = readonly [x: number, y: number];

const PACKAGES = { bag: true, box: true, tin: true } as const;
export type PackageShape = keyof typeof PACKAGES;
const LABELS = { rectangle: true, arch: true, circle: true } as const;
export type LabelShape = keyof typeof LABELS;
const LETTERINGS = { plain: true, heavy: true, narrow: true, serif: true, script: true, blackletter: true } as const;
export type Lettering = keyof typeof LETTERINGS;
const DIRECTIONS = { across: true, up: true } as const;
export type Direction = keyof typeof DIRECTIONS;

export interface Area {
  readonly color: Color;
  readonly points: readonly Point[];
}
/** One flat piece of an illustration. */
export type ArtShape =
  ({ readonly shape: "polygon" } & Area) | ({ readonly shape: "ellipse"; readonly color: Color } & Box);
export interface Label extends Box {
  readonly color: Color;
  readonly shape: LabelShape;
}
export interface Words extends Box {
  /** As it was read. Only its capitals count if Ritual knows the name better. */
  readonly text: string;
  readonly color: Color;
  readonly lettering: Lettering;
}
export interface Brand extends Words {
  /** `up` is read from the bottom to the top. */
  readonly direction: Direction;
}

export interface BagLook {
  readonly shape: PackageShape;
  readonly color: Color;
  /** Large plain parts in another color. */
  readonly areas: readonly Area[];
  readonly label: Label | undefined;
  /** From back to front. */
  readonly art: readonly ArtShape[];
  /** The roaster, or a line of its coffees. */
  readonly brand: Brand | undefined;
  readonly name: Words | undefined;
}

/** More than this is no simple picture any more, and would be drawn in every list. */
const MOST = { areas: 3, art: 10, points: 12, letters: 40 };
const FEWEST_POINTS = 3;
/** Smaller than this, nobody would see it. */
const SMALLEST = 2;

/** `undefined` without a shape and a color. Anything else that makes no sense is left out, and the rest still counts. */
export function readLook(given: unknown): BagLook | undefined {
  if (!isParts(given)) return undefined;
  const { shape } = given;
  const color = colorIn(given.color);
  if (!isIn(PACKAGES, shape) || !color) return undefined;
  const words = wordsIn(given.brand);
  const direction = isParts(given.brand) ? given.brand.direction : undefined;
  return {
    shape,
    color,
    areas: listIn(given.areas, MOST.areas, areaIn),
    label: labelIn(given.label),
    art: listIn(given.art, MOST.art, artIn),
    brand: words && { ...words, direction: isIn(DIRECTIONS, direction) ? direction : "across" },
    name: wordsIn(given.name),
  };
}

const isIn = <T extends string>(all: Readonly<Record<T, true>>, value: unknown): value is T =>
  typeof value === "string" && isOneOf(all, value);
export const colorIn = (value: unknown): Color | undefined =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? (value.toLowerCase() as Color) : undefined;

/** How much red, green and blue it has, from 0 to 1. */
export const partsOfColor = (color: Color): readonly [red: number, green: number, blue: number] => {
  const part = (at: number) => parseInt(color.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};
/** Roughly as an eye sees it, from 0 to 1. */
export function lightnessOf(color: Color): number {
  const [red, green, blue] = partsOfColor(color);
  return 0.3 * red + 0.59 * green + 0.11 * blue;
}

/** Inside the front, and no finer than anybody sees. */
const percentIn = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.min(100, Math.max(0, value)) * 10) / 10
    : undefined;

function boxIn({ left: x, top: y, width: w, height: h }: Parts): Box | undefined {
  const [left, top, width, height] = [percentIn(x), percentIn(y), percentIn(w), percentIn(h)];
  if (left === undefined || top === undefined || width === undefined || height === undefined) return undefined;
  const box = { left, top, width: toEdge(left, width), height: toEdge(top, height) };
  return box.width >= SMALLEST && box.height >= SMALLEST ? box : undefined;
}
const toEdge = (from: number, size: number) => Math.round(Math.min(size, 100 - from) * 10) / 10;

function listIn<T>(given: unknown, most: number, read: (item: Parts) => T | undefined): readonly T[] {
  const all: readonly unknown[] = Array.isArray(given) ? given.slice(0, most) : [];
  return all.flatMap((item) => (isParts(item) ? (read(item) ?? []) : []));
}

function pointIn(given: unknown): Point | undefined {
  if (!Array.isArray(given) || given.length !== 2) return undefined;
  const [x, y] = [percentIn(given[0]), percentIn(given[1])];
  return x === undefined || y === undefined ? undefined : [x, y];
}
/** All of its points or nothing: without one of them it's another shape. */
function areaIn({ color: given, points: all }: Parts): Area | undefined {
  const color = colorIn(given);
  if (!color || !Array.isArray(all) || all.length < FEWEST_POINTS || all.length > MOST.points) return undefined;
  const points = all.flatMap((each: unknown) => {
    const point = pointIn(each);
    return point ? [point] : [];
  });
  return points.length === all.length ? { color, points } : undefined;
}
function artIn(given: Parts): ArtShape | undefined {
  if (given.shape === "polygon") {
    const area = areaIn(given);
    return area && { shape: "polygon", ...area };
  }
  const color = colorIn(given.color);
  const box = boxIn(given);
  return given.shape === "ellipse" && color && box ? { shape: "ellipse", color, ...box } : undefined;
}
function labelIn(given: unknown): Label | undefined {
  if (!isParts(given) || !isIn(LABELS, given.shape)) return undefined;
  const color = colorIn(given.color);
  const box = boxIn(given);
  return color && box && { shape: given.shape, color, ...box };
}
function wordsIn(given: unknown): Words | undefined {
  if (!isParts(given) || typeof given.text !== "string") return undefined;
  const text = given.text.replace(/\s+/g, " ").trim().slice(0, MOST.letters).trim();
  const color = colorIn(given.color);
  const box = boxIn(given);
  if (text === "" || !color || !box) return undefined;
  return { text, color, lettering: isIn(LETTERINGS, given.lettering) ? given.lettering : "plain", ...box };
}
