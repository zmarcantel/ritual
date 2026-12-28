// The last shots as threads of one wide ribbon, sorted by how they differ. It follows the average shot, and opens and closes as one shot's
// pressure did. Most numbers here were found by looking, so there's no more to them than that they look right.

import { POINTS, type ShotCurve } from "../station/shot-curve.ts";
import { css, HEIGHT, mix, type Pattern, type Rgb } from "./pattern.ts";

const COLUMNS = 121;
const TURN = Math.PI * 2;
/** With this pace, a breath takes about 3.5 minutes. */
const PACE = 0.15;
/** With more shots than this, every third one is left out. It isn't missed, and it's cheaper. */
const MANY = 27;
const INKS: readonly Rgb[] = [
  [127, 196, 180],
  [220, 179, 148],
  [177, 168, 234],
];

/** From about -1 to 1. Three rhythms that never meet again. */
const drift = (t: number, period: number, from: number) =>
  (Math.sin((t / period) * TURN + from) +
    0.6 * Math.sin((t / (period * 1.618)) * TURN + from * 2.3) +
    0.4 * Math.sin((t / (period * 2.414)) * TURN + from * 4.1)) /
  2;
const eased = (x: number) => {
  const part = Math.min(1, Math.max(0, x));
  return part * part * (3 - 2 * part);
};
const blur = (values: readonly number[], reach: number): number[] =>
  values.map((_, index) => {
    let sum = 0;
    for (let near = -reach; near <= reach; near++) {
      sum += values[Math.min(values.length - 1, Math.max(0, index + near))]!;
    }
    return sum / (2 * reach + 1);
  });
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, value, index) => sum + value * b[index]!, 0);
/** `part` is from 0 to 1. */
const at = (values: readonly number[], part: number) => {
  const place = Math.min(1, Math.max(0, part)) * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(place));
  return values[index]! + (values[index + 1]! - values[index]!) * (place - index);
};

interface Prepared {
  readonly mean: readonly number[];
  /** How each differs from the average, those that are alike next to each other. */
  readonly threads: readonly {
    readonly differs: readonly number[];
    readonly age: number;
    readonly isNewest: boolean;
  }[];
  /** How far each breath opens, and how far along it is by then. */
  readonly breaths: readonly { readonly opens: readonly number[]; readonly along: readonly number[] }[];
}

function prepareShots(curves: readonly ShotCurve[]): Prepared {
  const step = (POINTS - 1) / (COLUMNS - 1);
  const shots = curves.map(({ pressure }) =>
    blur(
      blur(
        Array.from({ length: COLUMNS }, (_, column) => pressure[column * step]! / 9),
        2,
      ),
      2,
    ),
  );
  const mean = shots[0]!.map((_, column) => shots.reduce((sum, shot) => sum + shot[column]!, 0) / shots.length);
  const raw = shots.map((shot) => shot.map((value, column) => value - mean[column]!));
  const usual = Math.sqrt(raw.reduce((sum, each) => sum + dot(each, each), 0) / (COLUMNS * shots.length)) || 1;
  const differs = raw.map((each) => blur(each, 3));

  // The one way in which they differ the most, found by power iteration. They're sorted along it.
  let axis = mean.map((_, column) => Math.sin(column / 9) + 0.01 * column);
  for (let round = 0; round < 12; round++) {
    const next = axis.map(() => 0);
    for (const each of differs) {
      const weight = dot(each, axis);
      for (const [column, value] of each.entries()) next[column]! += value * weight;
    }
    const length = Math.hypot(...next) || 1;
    axis = next.map((value) => value / length);
  }
  const threads = differs
    .map((each, index) => ({
      place: dot(each, axis),
      // One that's very different shouldn't leave the ribbon.
      differs: each.map((value) => 2.3 * Math.tanh(value / usual / 2.3)),
      age: shots.length === 1 ? 1 : index / (shots.length - 1),
      isNewest: index === shots.length - 1,
    }))
    .sort((a, b) => a.place - b.place);

  const breaths = shots.map((shot) => {
    const soft = blur(blur(shot, 8), 8);
    const highest = Math.max(...soft) || 1;
    const along = [0];
    for (let column = 1; column < COLUMNS; column++) along.push(along[column - 1]! + soft[column]! + 0.04);
    return {
      opens: soft.map((value, column) => (value / highest) * eased(column / 38) * eased((COLUMNS - 1 - column) / 50)),
      along: along.map((value) => value / along[COLUMNS - 1]!),
    };
  });
  return { mean, threads, breaths };
}

export const BREATH: Pattern = {
  name: "Breath",
  shots: 40,
  prepare(curves, tint) {
    const { mean, threads, breaths } = prepareShots(curves);
    const inks = INKS.map(tint);
    const inkAt = (part: number) => {
      const place = Math.min(1, Math.max(0, part)) * 2;
      const index = Math.min(1, Math.floor(place));
      return mix(inks[index]!, inks[index + 1]!, place - index);
    };
    /** Filled from each of these to the next. With few shots, there's nothing to skip. */
    const every = threads.length > 9 ? 3 : 1;
    const isLeftOut = (index: number) => threads.length > MANY && index % 3 === 2;

    const xs = new Float32Array(COLUMNS);
    const ys = new Float32Array(COLUMNS);
    const open = new Float32Array(COLUMNS);
    const fan = new Float32Array(COLUMNS);
    const bow = new Float32Array(COLUMNS);

    return ({ canvas, width, hairline, seconds }) => {
      const t = seconds * PACE;
      // Always forward: one breath is one shot.
      const breath = 1000 + t / 32 + 0.07 * Math.sin((t / 97) * TURN) + 0.04 * Math.sin((t / 61) * TURN + 1);
      const now = breaths[Math.floor(breath) % breaths.length]!;
      const breathPart = breath - Math.floor(breath);
      const opens = at(now.opens, breathPart) ** 0.8;
      const crest = -0.25 + 1.4 * at(now.along, breathPart);

      const high = HEIGHT * (0.34 + 0.1 * drift(t, 89, 2));
      const middle = HEIGHT * (0.52 + 0.2 * drift(t, 211, 1));
      const tilt = HEIGHT * 0.24 * drift(t, 251, 8);
      const bend = HEIGHT * 0.2 * drift(t, 193, 4);
      const span = width * (1.32 + 0.2 * drift(t, 277, 6));
      const left = -(span - width) * (0.5 + 0.42 * drift(t, 167, 7));
      const pull = 0.06 * drift(t, 139, 10);
      const turning = 0.5 + 0.16 * drift(t, 331, 5);
      const rest = 27 + 6 * drift(t, 131, 7);
      const breadth = (112 + 12 * drift(t, 113, 9)) * (0.8 + 0.4 * opens);
      for (let column = 0; column < COLUMNS; column++) {
        const m = column / (COLUMNS - 1);
        const fromCrest = m - crest;
        const near = Math.exp(-((fromCrest / (fromCrest > 0 ? 0.5 : 0.65)) ** 2));
        open[column] = rest * (0.6 + 0.4 * drift(t, 59, m * 2.2)) + 58 * opens * near;
        fan[column] = breadth * (0.9 + 0.2 * drift(t, 73, m * 2.9 + 1)) * (1 + 0.9 * opens * near);
        bow[column] = Math.exp(0.55 * drift(t, 67, m * 3.1 + 2));
        xs[column] = left + (m + pull * Math.sin(m * TURN)) * span;
        ys[column] =
          middle -
          (mean[column]! - 0.45) * high +
          (m - 0.5) * tilt +
          bend * (4 * (m - 0.5) ** 2 - 0.33) +
          24 * Math.sin(m * 4.4 + (t / 71) * TURN);
      }
      const y = (index: number, column: number) => {
        const side = threads.length === 1 ? 0 : index / (threads.length - 1) - 0.5;
        const away = Math.sign(side) * 0.5 * Math.abs(side * 2) ** bow[column]!;
        return ys[column]! - threads[index]!.differs[column]! * open[column]! - away * fan[column]!;
      };
      const color = (m: number) =>
        inkAt(m < turning ? (0.5 * m) / turning : 0.5 + (0.5 * (m - turning)) / (1 - turning));
      const lit = (m: number) => 0.62 + 0.38 * opens * Math.exp(-(((m - crest + 0.06) / 0.22) ** 2));
      const shade = (stops: number, light: (m: number) => number) => {
        const made = canvas.createLinearGradient(left, 0, left + span, 0);
        for (let stop = 0; stop <= stops; stop++)
          made.addColorStop(stop / stops, css(color(stop / stops), light(stop / stops)));
        return made;
      };
      const trace = (index: number) => {
        canvas.beginPath();
        for (let column = 0; column < COLUMNS; column++) canvas.lineTo(xs[column]!, y(index, column));
      };

      canvas.globalCompositeOperation = "lighter";
      canvas.lineJoin = "round";
      canvas.strokeStyle = shade(12, lit);
      canvas.lineWidth = 2.6 * hairline;
      for (const [index, { age, isNewest }] of threads.entries()) {
        if (isLeftOut(index) && !isNewest) continue;
        trace(index);
        if (!isNewest) {
          canvas.globalAlpha = 0.15 + 0.27 * age * age;
          canvas.stroke();
        }
        const next = Math.min(threads.length - 1, index + every);
        if (index % every !== 0 || next === index) continue;
        for (let column = COLUMNS - 1; column >= 0; column -= 2) canvas.lineTo(xs[column]!, y(next, column));
        // Fainter where it's wide, or its edges would look like cut paper.
        canvas.fillStyle = shade(16, (m) => {
          const column = Math.round(m * (COLUMNS - 1));
          return lit(m) / (1 + ((y(index, column) - y(next, column)) / 46) ** 2);
        });
        canvas.globalAlpha = 0.21 + 0.05 * Math.sin(index * 0.9 + t / 37);
        canvas.fill();
      }
      // The newest shot is always there, and the brightest.
      trace(threads.findIndex(({ isNewest }) => isNewest));
      canvas.globalAlpha = 0.72;
      canvas.lineWidth = 3.6 * hairline;
      canvas.stroke();
    };
  },
};
