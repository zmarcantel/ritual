// How the pressure and flow of a shot went, whatever its length.

/** Evenly spread from the first water to the last. */
export const POINTS = 241;

export interface ShotCurve {
  /** In bar. */
  readonly pressure: ArrayLike<number>;
  /** In ml/s. */
  readonly flow: ArrayLike<number>;
}
export interface Measured {
  /** In ms, from whenever. */
  readonly at: number;
  readonly pressure: number;
  readonly flow: number;
}

/** A shorter one was a purge, or stopped before anything happened. */
const SHORTEST_MS = 8_000;
const isRunning = ({ pressure, flow }: Measured) => pressure > 0.3 || flow > 0.2;

function lastOf(measured: readonly Measured[]): number {
  let last = measured.length - 1;
  while (last >= 0 && !isRunning(measured[last]!)) last--;
  return last;
}

/** `undefined` for something that isn't much of a shot. */
export function toCurve(measured: readonly Measured[]): ShotCurve | undefined {
  const first = measured.findIndex(isRunning);
  const last = lastOf(measured);
  const shot = measured.slice(first, last + 1);
  const [begin, end] = [shot[0]?.at ?? 0, shot[shot.length - 1]?.at ?? 0];
  if (first < 0 || end - begin < SHORTEST_MS) return undefined;
  const pressure = new Float32Array(POINTS);
  const flow = new Float32Array(POINTS);
  let next = 1;
  for (let point = 0; point < POINTS; point++) {
    const at = begin + ((end - begin) * point) / (POINTS - 1);
    while (next < shot.length - 1 && shot[next]!.at < at) next++;
    const [a, b] = [shot[next - 1]!, shot[next]!];
    const part = b.at > a.at ? Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at))) : 0;
    // A sensor can be off, and one wild value would bend the whole picture.
    pressure[point] = Math.min(12, Math.max(0, a.pressure + (b.pressure - a.pressure) * part));
    flow[point] = Math.min(8, Math.max(0, a.flow + (b.flow - a.flow) * part));
  }
  return { pressure, flow };
}
