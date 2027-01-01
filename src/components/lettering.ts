// The fonts of a drawn bag. How large a word can be depends on its font, so nothing is written before that is there.

import { createSignal } from "solid-js";
import type { Lettering } from "../station/bag-look.ts";

/** Those that the theme and the screensaver have already, and two more. */
export const FACES: Readonly<Record<Lettering, { readonly family: string; readonly weight: number }>> = {
  plain: { family: "Geist", weight: 700 },
  heavy: { family: "Geist", weight: 900 },
  narrow: { family: "Oswald", weight: 600 },
  serif: { family: "Fraunces", weight: 700 },
  script: { family: "Pacifico", weight: 400 },
  blackletter: { family: "Pirata One", weight: 400 },
};
/** Large enough that rounding doesn't matter. */
const MEASURED_AT = 100;
const fontOf = (lettering: Lettering) => {
  const { family, weight } = FACES[lettering];
  return `${weight} ${MEASURED_AT}px "${family}"`;
};

const [ready, setReady] = createSignal<ReadonlySet<Lettering>>(new Set());
const asked = new Set<Lettering>();
export const canWrite = (lettering: Lettering): boolean => ready().has(lettering);
/** The browser only gets a font once something needs it. Without it, the words are in another one. */
export function loadLettering(lettering: Lettering): void {
  if (asked.has(lettering)) return;
  asked.add(lettering);
  const isThere = () => setReady((now) => new Set([...now, lettering]));
  // Browsers all have it, but not where the components are tested.
  const fonts: FontFaceSet | undefined = document.fonts;
  if (fonts) void fonts.load(fontOf(lettering)).then(isThere, isThere);
  else isThere();
}

/** Of a letter, if the browser can't say. */
const ABOUT = 0.6;
let canvas: CanvasRenderingContext2D | null | undefined;
export function measure(text: string, lettering: Lettering): number {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) return text.length * ABOUT;
  canvas.font = fontOf(lettering);
  return canvas.measureText(text).width / MEASURED_AT;
}
