// Styles: what's different about "Extra Hot" or "Light Milk", for any drink. The guide's page on drinks has the order of the layers.

import { isParts, readList, type Parts } from "./kept.ts";
import type { Grams, Milliliters } from "./units.ts";

declare const isStyle: unique symbol;
export type StyleId = string & { readonly [isStyle]: true };
declare const isPercent: unique symbol;
export type Percent = number & { readonly [isPercent]: true };
type Degrees = number;

/** Either exactly this, or some more or less than it would have been. In Rust: `enum Tweak<T, C> { To(T), By(C) }`. */
export type Tweak<Value extends number = number, Change extends number = number> =
  { readonly type: "to"; readonly value: Value } | { readonly type: "by"; readonly value: Change };

/** Without a value, it's as usual. */
export interface StyleChanges {
  /** Only ever set, because it follows the dose already, and "1:2.5" is how people say it. */
  readonly ratio?: Extract<Tweak, { type: "to" }> | undefined;
  readonly dose?: Tweak | undefined;
  readonly brewTemperature?: Tweak<Degrees> | undefined;
  readonly milkTemperature?: Tweak<Degrees> | undefined;
  /** By a part of it, because 20g less is half of a cortado's milk, and a ninth of a latte's. */
  readonly milk?: Tweak<Grams, Percent> | undefined;
  readonly waterTemperature?: Tweak<Degrees> | undefined;
  readonly water?: Tweak<Milliliters, Percent> | undefined;
}
export type StyleKey = keyof StyleChanges;
/** In the order in which a drink is made. */
export const STYLE_KEYS = [
  "ratio",
  "dose",
  "brewTemperature",
  "milkTemperature",
  "milk",
  "waterTemperature",
  "water",
] as const satisfies readonly StyleKey[];

export interface Style {
  readonly id: StyleId;
  readonly name: string;
  readonly changes: StyleChanges;
}

export interface Styles {
  /** `undefined` is as usual. */
  readonly chosen: StyleId | undefined;
  readonly all: readonly Style[];
}
export const NO_STYLES: Styles = { chosen: undefined, all: [] };

export const styleOf = ({ all }: Styles, id: StyleId | undefined): Style | undefined =>
  all.find((style) => style.id === id);
export const chosenStyle = (styles: Styles): Style | undefined => styleOf(styles, styles.chosen);

/** What it changes about the shot. The rest is about what's added after it. */
const OF_SHOT: readonly StyleKey[] = ["ratio", "dose", "brewTemperature"];
export const changesShot = ({ changes }: Style): boolean => OF_SHOT.some((key) => changes[key] !== undefined);

/** With one of them added, or changed. */
export const withStyle = (styles: Styles, style: Style): Styles => ({
  ...styles,
  all: styles.all.some(({ id }) => id === style.id)
    ? styles.all.map((each) => (each.id === style.id ? style : each))
    : [...styles.all, style],
});
export const withoutStyle = ({ chosen, all }: Styles, gone: StyleId): Styles => ({
  chosen: chosen === gone ? undefined : chosen,
  all: all.filter(({ id }) => id !== gone),
});

export function readStyles(kept: Parts): Styles {
  const all = readList(kept.all, readStyle) ?? [];
  return { all, chosen: all.find(({ id }) => id === kept.chosen)?.id };
}

function readStyle({ id, name, changes }: Parts): Style | undefined {
  if (typeof id !== "string" || typeof name !== "string" || !isParts(changes)) return undefined;
  const read = Object.fromEntries(
    STYLE_KEYS.flatMap((key) => {
      const tweak = readTweak(changes[key]);
      return tweak && (key !== "ratio" || tweak.type === "to") ? [[key, tweak]] : [];
    }),
  ) as StyleChanges;
  return { id: id as StyleId, name, changes: read };
}

function readTweak(kept: unknown): Tweak | undefined {
  if (!isParts(kept) || typeof kept.value !== "number" || !Number.isFinite(kept.value)) return undefined;
  const { type, value } = kept;
  if (type === "to") return value > 0 ? { type, value } : undefined;
  return type === "by" ? { type, value } : undefined;
}
