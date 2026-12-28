import type { ShotCurve } from "../station/shot-curve.ts";

export type Rgb = readonly [red: number, green: number, blue: number];
/** Every pattern is drawn as if the screen were this high, so that it looks the same on every tablet. */
export const HEIGHT = 744;
/** It moves so slowly that more would only cost battery. */
export const FRAMES_A_SECOND = 16;

export interface Frame {
  readonly canvas: CanvasRenderingContext2D;
  /** With `HEIGHT`. The canvas is scaled to it, and empty. */
  readonly width: number;
  /** One pixel of the display, which is by far the cheapest line to draw. */
  readonly hairline: number;
  /** Since it began, up to many hours. All that moves follows from it. */
  readonly seconds: number;
}
export interface Pattern {
  readonly name: string;
  /** From how many shots, at most. */
  readonly shots: number;
  /** Works out once what stays the same in every frame. There's at least one curve, and the newest is the last. */
  prepare(curves: readonly ShotCurve[], tint: (color: Rgb) => Rgb): (frame: Frame) => void;
}

/** As bright as before, without its color. */
export function toGray([red, green, blue]: Rgb): Rgb {
  const light = 0.299 * red + 0.587 * green + 0.114 * blue;
  return [light, light, light];
}
export const mix = (a: Rgb, b: Rgb, part: number): Rgb => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part,
];
export const css = ([red, green, blue]: Rgb, alpha: number): string =>
  `rgba(${Math.round(red)},${Math.round(green)},${Math.round(blue)},${alpha.toFixed(3)})`;
