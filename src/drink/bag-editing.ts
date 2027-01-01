// Changes the picture of a bag by hand. Each change is made to the picture as it was before any of them, so going back to what it had gives
// exactly that again, with the colors of its lettering.

import {
  colorIn,
  lightnessOf,
  partsOfColor,
  type BagLook,
  type Box,
  type Color,
  type Label,
  type LabelShape,
  type PackageShape,
  type Point,
  type Words,
} from "../station/bag-look.ts";
import type { CoffeeNames } from "../station/coffees.ts";
import { shortened } from "./similar.ts";

export type LabelChoice = "none" | LabelShape;

/** What somebody chose. The rest stays as it was. */
export interface BagChanges {
  readonly shape?: PackageShape;
  readonly color?: Color;
  readonly label?: LabelChoice;
  readonly labelColor?: Color;
  /** Whether what's drawn on it is there. */
  readonly hasArt?: boolean;
}

const color = (hex: string): Color => colorIn(hex)!;
export interface BagColor {
  readonly name: string;
  readonly color: Color;
}
const CREAM = color("#f3eee4");
const BLACK = color("#232326");
const DARK_BLUE = color("#3b5ba9");
const COLORS: readonly BagColor[] = [
  { name: "Pink", color: color("#f48fc9") },
  { name: "Red", color: color("#c0392b") },
  { name: "Orange", color: color("#e8692b") },
  { name: "Yellow", color: color("#f2b92c") },
  { name: "Green", color: color("#3e8e5a") },
  { name: "Light blue", color: color("#1aaed8") },
  { name: "Dark blue", color: DARK_BLUE },
  { name: "Purple", color: color("#5b3a96") },
  { name: "Cream", color: CREAM },
  { name: "Sand", color: color("#a39b7e") },
  { name: "Brown", color: color("#6b4a35") },
  { name: "Black", color: BLACK },
];

const distance = (a: Color, b: Color) => {
  const [from, to] = [partsOfColor(a), partsOfColor(b)];
  return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
};
/** The bag's own color takes the place of the one that's most like it, so that it can be chosen again. */
export function colorsWith(own: Color | undefined): readonly BagColor[] {
  if (!own) return COLORS;
  const nearest = COLORS.reduce((best, each) => (distance(each.color, own) < distance(best.color, own) ? each : best));
  return COLORS.map((each) => (each === nearest ? { ...each, color: own } : each));
}

/** What a coffee without a picture starts with. */
export const plainLook = ({ roaster, name }: CoffeeNames): BagLook => ({
  shape: "bag",
  color: DARK_BLUE,
  areas: [],
  label: { shape: "rectangle", color: CREAM, left: 12, top: 48, width: 76, height: 36 },
  art: [],
  brand: {
    text: shortened(roaster, "roaster").toUpperCase(),
    color: CREAM,
    lettering: "heavy",
    direction: "across",
    left: 14,
    top: 22,
    width: 72,
    height: 16,
  },
  name: { text: name, color: BLACK, lettering: "plain", left: 18, top: 56, width: 64, height: 20 },
});

const LABEL = { left: 12, width: 76, height: 34 };
const EDGE = 4;
/** Around the name, which is what a label is for. */
function newLabel(shape: LabelShape, { name, color: behindIt }: BagLook): Label {
  const middle = name ? name.top + name.height / 2 : 62;
  const top = Math.min(100 - EDGE - LABEL.height, Math.max(EDGE, middle - LABEL.height / 2));
  return { ...LABEL, shape, top, color: distance(behindIt, CREAM) < 0.3 ? BLACK : CREAM };
}

function labelOf(look: BagLook, { label: choice, labelColor }: BagChanges): Label | undefined {
  if (choice === "none") return undefined;
  const label = look.label ?? (choice && newLabel(choice, look));
  return label && { ...label, shape: choice ?? label.shape, color: labelColor ?? label.color };
}

/** Whether a line from the point to the right crosses the outline an odd number of times. */
const isIn = ([x, y]: Point, outline: readonly Point[]): boolean =>
  outline.filter(([x1, y1], index) => {
    const [x2, y2] = outline[(index + 1) % outline.length]!;
    return y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
  }).length %
    2 ===
  1;
const contains = ({ left, top, width, height }: Box, [x, y]: Point): boolean =>
  x > left && x < left + width && y > top && y < top + height;

function behind(words: Box, { label, areas, color: itself }: BagLook): Color {
  const middle = [words.left + words.width / 2, words.top + words.height / 2] as const;
  if (label && contains(label, middle)) return label.color;
  return [...areas].reverse().find(({ points }) => isIn(middle, points))?.color ?? itself;
}

/** With less between them than this, nobody can read it. */
const LEAST_CONTRAST = 0.35;
/** Lettering only gets another color if what's behind it did, and it can't be read on that. */
function readable<W extends Words>(words: W | undefined, before: BagLook, after: BagLook): W | undefined {
  if (!words) return undefined;
  const now = behind(words, after);
  const isFine =
    now === behind(words, before) || Math.abs(lightnessOf(now) - lightnessOf(words.color)) >= LEAST_CONTRAST;
  return isFine ? words : { ...words, color: lightnessOf(now) > 0.5 ? BLACK : CREAM };
}

export function changed(look: BagLook, changes: BagChanges): BagLook {
  const after: BagLook = {
    ...look,
    shape: changes.shape ?? look.shape,
    color: changes.color ?? look.color,
    label: labelOf(look, changes),
    ...(changes.hasArt === false ? { areas: [], art: [] } : {}),
  };
  return { ...after, brand: readable(look.brand, look, after), name: readable(look.name, look, after) };
}
