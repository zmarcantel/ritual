// Where everything goes on a drawn bag. What an AI says is a little off, so this puts the nearly centered in the center, keeps words off each
// other, and then makes each word as large as its place.

import type { BagLook, Box, Brand, Color, Label, Lettering, Words } from "../station/bag-look.ts";

/** The front, in the units of the drawing. Only the corners and the fold differ between a bag, a box and a tin. */
export const FRONT = { left: 2, top: 2, width: 90, height: 106 };
export const across = (percent: number): number => FRONT.left + (percent * FRONT.width) / 100;
export const down = (percent: number): number => FRONT.top + (percent * FRONT.height) / 100;

/** Between two things that mustn't touch, in percent, as everything up to `linesOf`. */
const GAP = 3;
const EDGE = 4;
/** This far from the center, somebody meant the center. */
const NEARLY = 12;
/** What words need at least, to be more than a line. */
const LOWEST = 6;
/** Lettering up the side leaves room for the rest. */
const WIDEST_UP = 34;
const NARROWEST = 20;

export interface Tidy {
  readonly label: Label | undefined;
  readonly brand: Brand | undefined;
  readonly name: Words | undefined;
}

const clamp = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value));
const middle = ({ left, width }: Box) => left + width / 2;
const center = ({ top, height }: Box) => top + height / 2;
const isInside = (box: Box, of: Box) =>
  middle(box) > of.left && middle(box) < of.left + of.width && center(box) > of.top && center(box) < of.top + of.height;

/** Cut off at both ends, or all of it if too little would be left. */
function between<T extends Box>(box: T, from: number, to: number): T {
  const left = Math.max(box.left, from);
  const right = Math.min(box.left + box.width, to);
  return right - left < NARROWEST ? { ...box, left: from, width: to - from } : { ...box, left, width: right - left };
}
const centered = <T extends Box>(box: T): T =>
  Math.abs(middle(box) - 50) < NEARLY ? { ...box, left: 50 - box.width / 2 } : box;

/** As wide as it's high on the bag, where a percent down is more than one across. */
function round(label: Label, from: number, to: number): Label {
  const size = (label.width * FRONT.width + label.height * FRONT.height) / 2;
  const width = Math.min(size / FRONT.width, to - from, ((100 - 2 * EDGE) * FRONT.height) / FRONT.width);
  const height = (width * FRONT.width) / FRONT.height;
  return {
    ...label,
    width,
    height,
    left: clamp(middle(label) - width / 2, from, to - width),
    top: clamp(center(label) - height / 2, EDGE, 100 - EDGE - height),
  };
}

/** As wide as the label allows, and nowhere over its edge. */
function on<T extends Box>(label: Label, words: T): T {
  const width = label.width * (label.shape === "circle" ? 0.78 : 0.82);
  const inset = label.height * 0.1;
  const [from, to] = [label.top + inset, label.top + label.height - inset];
  const height = clamp(words.height, Math.min(LOWEST, to - from), to - from);
  return { ...words, left: middle(label) - width / 2, width, height, top: clamp(words.top, from, to - height) };
}

/** Whichever is higher stays above the other. */
function apart(brand: Brand, name: Words): Pick<Tidy, "brand" | "name"> {
  const isBeside = brand.left + brand.width <= name.left || name.left + name.width <= brand.left;
  const isClear = brand.top + brand.height + GAP <= name.top || name.top + name.height + GAP <= brand.top;
  if (isBeside || isClear) return { brand, name };
  const isBrandFirst = center(brand) <= center(name);
  const [upper, lower] = isBrandFirst ? [brand, name] : [name, brand];
  const room = LOWEST + GAP / 2;
  const at = clamp((upper.top + upper.height + lower.top) / 2, room, 100 - room);
  const top = clamp(upper.top, 0, at - room);
  const from = at + GAP / 2;
  const above = { top, height: at - GAP / 2 - top };
  const below = { top: from, height: Math.max(lower.top + lower.height, from + LOWEST) - from };
  return isBrandFirst
    ? { brand: { ...brand, ...above }, name: { ...name, ...below } }
    : { brand: { ...brand, ...below }, name: { ...name, ...above } };
}

export function tidied({ label, brand, name }: BagLook): Tidy {
  let [from, to] = [EDGE, 100 - EDGE];
  let side = brand;
  if (brand?.direction === "up") {
    const width = Math.min(brand.width, WIDEST_UP);
    const isLeft = middle(brand) < 50;
    const left = isLeft ? clamp(brand.left, EDGE, NARROWEST) : clamp(brand.left, 100 - NARROWEST - width, 96 - width);
    side = { ...brand, left, width };
    if (isLeft) from = left + width + GAP;
    else to = left - GAP;
  }
  const isSideways = side?.direction === "up";
  const place = <T extends Box>(box: T) => between(isSideways ? box : centered(box), from, to);
  const its = label && (label.shape === "circle" ? round(label, from, to) : place(label));
  const put = <T extends Words>(words: T) => (its && label && isInside(words, label) ? on(its, words) : place(words));
  const named = name && put(name);
  if (isSideways || !side) return { label: its, brand: side, name: named };
  const placed = put(side);
  return { label: its, ...(named ? apart(placed, named) : { brand: placed, name: undefined }) };
}

/** How wide a text is, if it's 1 high. */
export type Measure = (text: string, lettering: Lettering) => number;
export interface Line {
  readonly text: string;
  readonly lettering: Lettering;
  readonly color: Color;
  /** The middle of its baseline, in the units of the drawing. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly isUp: boolean;
}

/** How much of its size a text takes, and how far its baseline is below its middle. Capitals have nothing below theirs. */
function heightOf(text: string, lettering: Lettering): { readonly takes: number; readonly baseline: number } {
  if (lettering === "script") return { takes: 1.3, baseline: 0.28 };
  return text === text.toUpperCase() ? { takes: 0.74, baseline: 0.36 } : { takes: 0.98, baseline: 0.27 };
}
const LINE = 1.04;

/** All the ways to have it on one line or two, without breaking a word. */
function waysToBreak(text: string): readonly (readonly string[])[] {
  const words = text.split(" ");
  return [[text], ...words.slice(1).map((_, at) => [words.slice(0, at + 1).join(" "), words.slice(at + 1).join(" ")])];
}

/** `text` in the place of `words`, as large as it fits. */
export function linesOf(words: Words, text: string, isUp: boolean, measure: Measure): readonly Line[] {
  const { lettering, color } = words;
  const [width, height] = [(words.width * FRONT.width) / 100, (words.height * FRONT.height) / 100];
  const [x, y] = [across(middle(words)), down(center(words))];
  const { takes, baseline } = heightOf(text, lettering);
  const [long, high] = isUp ? [height, width] : [width, height];
  const sizeOf = (lines: readonly string[]) =>
    Math.min(
      high / (takes + (lines.length - 1) * LINE),
      ...lines.map((line) => long / Math.max(0.01, measure(line, lettering))),
    );
  // Lettering up the side is one word, or nearly.
  const [first = [text], ...others] = isUp ? [[text]] : waysToBreak(text);
  const lines = others.reduce((best, each) => (sizeOf(each) > sizeOf(best) ? each : best), first);
  const size = sizeOf(lines);
  return lines.map((line, index) => {
    const below = (index - (lines.length - 1) / 2) * LINE * size + baseline * size;
    return { text: line, lettering, color, size, isUp, x: isUp ? x + below : x, y: isUp ? y : y + below };
  });
}
