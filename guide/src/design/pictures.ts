import { createSignal } from "solid-js";
import measured from "./measured.json";

export type Theme = "dark" | "light";
export type ScreenName = keyof typeof measured.pictures;

export interface Picture {
  width: number;
  height: number;
  /** Where each marked part is: left, top, width and height, as parts of the picture from 0 to 1. */
  marks: Readonly<Record<string, readonly number[]>>;
}

/** Pages aren't type-checked, so a name that doesn't exist has to fail when the guide is built. */
export function pictureOf(name: ScreenName): Picture {
  const picture = (measured.pictures as Readonly<Record<string, Picture | undefined>>)[name];
  if (!picture) throw new Error(`There's no picture called "${name}". The names are in scripts/design/screens.ts.`);
  return picture;
}

export function markNumber(name: ScreenName, mark: string): number {
  const found = Object.keys(pictureOf(name).marks).indexOf(mark);
  if (found < 0) throw new Error(`The picture "${name}" has no mark called "${mark}".`);
  return found + 1;
}

export const colours: Readonly<Record<Theme, Readonly<Record<string, string | undefined>>>> = measured.colours;

// Shared by every picture, so that choosing once is enough.
export const [theme, setTheme] = createSignal<Theme>("dark");
export const [marksShown, setMarksShown] = createSignal(true);
