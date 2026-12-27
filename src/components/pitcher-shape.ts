/** What's in the pitcher, in g. */
export interface Portions {
  readonly steamed: number;
  /** Of that, what goes into the cup. */
  readonly inDrink: number;
  /** How many times as much it is with its foam. */
  readonly growsTo: number;
}

export type LayerName = "foam" | "milk" | "leftover";
export interface Layer {
  readonly name: LayerName;
  /** From the bottom, where 1 is the whole height of the pitcher. */
  readonly from: number;
  readonly to: number;
}

/** Milk from the fridge is always drawn this high. So it shows parts, and nobody takes it for a level to pour to. */
export const MILK_HEIGHT = 0.58;
/** Less than this part of the milk is only how somebody pours. */
const WORTH_SHOWING = 0.05;

/**
 * From the top down. Once it's steamed, foam and milk are one, so there's no foam of its own then. The leftover has a part of
 * all of it from the start, or it would grow when it's steamed.
 */
export function layersOf({ steamed, inDrink, growsTo }: Portions, isSteamed: boolean): readonly Layer[] {
  const top = MILK_HEIGHT * growsTo;
  const part = steamed > 0 ? 1 - inDrink / steamed : 0;
  const leftover = part >= WORTH_SHOWING ? Math.min(part * top, MILK_HEIGHT) : 0;
  const milk: Layer = { name: "milk", from: leftover, to: isSteamed ? top : MILK_HEIGHT };
  return [
    ...(isSteamed ? [] : [{ name: "foam", from: MILK_HEIGHT, to: top } as const]),
    ...(milk.to - milk.from > 0.01 ? [milk] : []),
    ...(leftover > 0 ? [{ name: "leftover", from: 0, to: leftover } as const] : []),
  ];
}

/** The middle of each label, from the top down, at least `apart` from each other, and none below `lowest`. */
export function spread(wanted: readonly number[], apart: number, lowest: number): readonly number[] {
  return wanted.reduceRight<number[]>((below, at) => {
    const next = below[0];
    return [Math.min(at, next === undefined ? lowest : next - apart), ...below];
  }, []);
}
