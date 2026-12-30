// How the scale of a grinder's dial looks and moves. It's a collar seen from the front, so its notches close up toward both ends.

/** From one notch to the next at the mark, in px. A finger can stop at each. */
export const NOTCH = 23;
/** The collar's radius, as a part of the scale's width. */
const RADIUS = 204 / 457;
/** Further around than this, in radians, a notch is out of sight. */
const EDGE = 1.5;
/** A label is only written where the collar still faces the front. */
const FACING = 0.45;

export interface Place {
  /** From the mark, in px. */
  readonly x: number;
  /** How wide a label is there, from 0 to 1. 0 is none. */
  readonly label: number;
}

/** Where a notch is that's this many notches from the mark. `undefined` if it can't be seen. */
export function placeOf(notches: number, width: number): Place | undefined {
  const radius = width * RADIUS;
  const around = (notches * NOTCH) / radius;
  if (Math.abs(around) >= EDGE) return undefined;
  const facing = Math.cos(around);
  return { x: radius * Math.sin(around), label: facing > FACING ? facing : 0 };
}

/** How many notches there have to be for a scale of this width. */
export const notchesFor = (width: number): number => 2 * Math.ceil((width * RADIUS * EDGE) / NOTCH) + 2;

export interface Marks {
  /** Every so many notches is a long one, with its number. */
  readonly long: number;
  /** And a longer one between those, if there's one in the middle. */
  readonly middle: number | undefined;
}

/** Whole numbers are labeled if that's a good distance apart, as on most dials. Otherwise it's every tenth notch. */
export function marksFor(step: number): Marks {
  const inOne = Math.round(1 / step);
  const long = inOne >= 4 && inOne <= 10 && Math.abs(inOne * step - 1) < 1e-6 ? inOne : 10;
  return { long, middle: long % 2 === 0 ? long / 2 : undefined };
}

/** The notches hold a little: near one the scale moves less than the finger, and between two it moves more. */
export function held(at: number): number {
  const notch = Math.round(at);
  const past = at - notch;
  return notch + Math.sign(past) * 0.5 * (Math.abs(past) * 2) ** 1.9;
}

/** Slower than this, in notches a second, it stays where it's let go. */
const PUSH = 8;
const FURTHEST = 10;

/** How many notches it goes on after a push, at this speed in notches a second. */
export const goesOnBy = (speed: number): number =>
  Math.abs(speed) < PUSH ? 0 : Math.max(-FURTHEST, Math.min(FURTHEST, speed * 0.14));
