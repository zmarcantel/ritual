import { BRIGHTEST } from "../station/display.ts";
import type { Parts } from "./kept.ts";

/** The white around the camera's picture, which lights what's held up to it. */
export interface RingLight {
  /** How much of the page it takes on each side, in percent. 0 is without it. */
  readonly size: number;
  /** How bright the screen is meanwhile, in percent. At the least, it stays as it is. */
  readonly brightness: number;
}
export const RING_SIZES = { min: 0, max: 25, step: 5 };
/** Less than this wouldn't light anything, and the picture would be hard to see. */
export const RING_BRIGHTNESSES = { min: 40, max: 100, step: 10 };
export const FIRST_RING_LIGHT: RingLight = { size: 10, brightness: RING_BRIGHTNESSES.max };

/** `undefined` if the screen stays as it is. */
export function screenFor({ size, brightness }: RingLight): number | undefined {
  if (size === RING_SIZES.min || brightness === RING_BRIGHTNESSES.min) return undefined;
  return Math.min(brightness, BRIGHTEST);
}

export function readRingLight({ size, brightness }: Parts, initial: RingLight): RingLight {
  const read = (kept: unknown, { min, max }: typeof RING_SIZES, usual: number) =>
    typeof kept === "number" && kept >= min && kept <= max ? kept : usual;
  return {
    size: read(size, RING_SIZES, initial.size),
    brightness: read(brightness, RING_BRIGHTNESSES, initial.brightness),
  };
}
