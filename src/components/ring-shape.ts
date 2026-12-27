// Where things are on a ring: an arc that's open at the bottom. Angles are in radians, clockwise from the top.

const START = -2.4;
const SWEEP = 4.8;
/** From the edge of the drawing to the middle of the line. */
export const RING_INSET = 10;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A point on a ring of this size, `part` of the way along it. `outward` moves it away from the middle. */
export function pointAt(size: number, part: number, outward = 0): Point {
  const angle = START + SWEEP * part;
  const radius = size / 2 - RING_INSET + outward;
  return { x: size / 2 + radius * Math.sin(angle), y: size / 2 - radius * Math.cos(angle) };
}

/** The line along a ring between two parts of it, as an SVG path. */
export function arc(size: number, from: number, to: number): string {
  const start = pointAt(size, from);
  const end = pointAt(size, to);
  const radius = size / 2 - RING_INSET;
  const isLong = SWEEP * (to - from) > Math.PI ? 1 : 0;
  const at = ({ x, y }: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  return `M${at(start)}A${radius} ${radius} 0 ${isLong} 1 ${at(end)}`;
}

/** How far along the ring a direction from its middle is. In the opening at the bottom, it's the nearer end. */
export function partToward({ x, y }: Point): number {
  return Math.min(1, Math.max(0, (Math.atan2(x, -y) - START) / SWEEP));
}
