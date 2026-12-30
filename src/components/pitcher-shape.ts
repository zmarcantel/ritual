// What's in the pitcher, as shapes. `Pitcher` draws it. The guide's page on milk says what it's for.

/** What's in the pitcher, in g. */
export interface Portions {
  readonly steamed: number;
  /** Of that, what goes into the cup. */
  readonly inDrink: number;
  /** In g for each ml. */
  readonly density: number;
  /** How many times as much it is with its foam. */
  readonly growsTo: number;
}

export type LayerName = "foam" | "milk" | "staysIn";
/** In px, from the top of the picture. */
export interface Layer {
  readonly name: LayerName;
  readonly top: number;
  readonly bottom: number;
}

/** The inside, in px. Its sides lean in a little: `left` and `right` are where they are at the bottom, and at the top. */
export const INSIDE = {
  top: 12,
  bottom: 174,
  corner: 24,
  left: { bottom: 6, top: 13 },
  right: { bottom: 140, top: 136 },
} as const;
/** Between two parts. */
const GAP = 3;
/** In px², for each ml. It's always the same, so that two drinks can be compared. */
const AREA = 70.7;
/** The highest that it's ever drawn. Then everything in it shrinks. */
const FULLEST = 24;
/** How finely the area is added up, in px. */
const STEP = 0.1;
/** Less than this part of the milk is only how somebody pours. */
const WORTH_SHOWING = 0.05;

const HEIGHT = INSIDE.bottom - INSIDE.top;
const between = ({ bottom, top }: { readonly bottom: number; readonly top: number }, y: number) =>
  bottom + ((top - bottom) * (INSIDE.bottom - y)) / HEIGHT;
export const leftAt = (y: number): number => between(INSIDE.left, y);
export const rightAt = (y: number): number => between(INSIDE.right, y);

/** How wide the inside is at this height, with its round corners. */
function widthAt(y: number): number {
  const { corner, bottom } = INSIDE;
  const into = y - (bottom - corner);
  const cut = into > 0 ? corner - Math.sqrt(Math.max(0, corner * corner - into * into)) : 0;
  return rightAt(y) - leftAt(y) - 2 * cut;
}

/** How high this much stands, if it begins at `bottom`. */
function topOf(bottom: number, area: number): number {
  let y = bottom;
  for (let left = area; left > 0; y -= STEP) left -= widthAt(y) * STEP;
  return y;
}

/** From the bottom up, all to scale: somebody sees how much foam there is, and that not all of it is for the cup. */
export function layersOf({ steamed, inDrink, density, growsTo }: Portions): readonly Layer[] {
  const all = steamed / density;
  const leftover = Math.max(0, steamed - inDrink) / density;
  const staysIn = leftover >= all * WORTH_SHOWING ? leftover : 0;
  const parts: readonly (readonly [LayerName, number])[] = [
    ["staysIn", staysIn],
    ["milk", all - staysIn],
    ["foam", all * (growsTo - 1)],
  ];
  const fill = (perMl: number) => {
    let bottom: number = INSIDE.bottom;
    return parts
      .filter(([, ml]) => ml > 0)
      .map(([name, ml]): Layer => {
        const layer = { name, bottom, top: topOf(bottom, ml * perMl) };
        bottom = layer.top - GAP;
        return layer;
      });
  };
  let perMl = AREA;
  let layers = fill(perMl);
  while ((layers[layers.length - 1]?.top ?? INSIDE.bottom) < FULLEST) layers = fill((perMl *= 0.95));
  return layers;
}

/** The middle of each label, from the top down, at least `apart` from each other, and none below `lowest`. */
export function spread(wanted: readonly number[], apart: number, lowest: number): readonly number[] {
  return wanted.reduceRight<number[]>((below, at) => {
    const next = below[0];
    return [Math.min(at, next === undefined ? lowest : next - apart), ...below];
  }, []);
}
