// A sheet of fine threads between the newest shot's pressure and an older shot's flow. Waves travel along it, it twists, gathers into
// pleats, and breathes. Most numbers here were found by looking, so there's no more to them than that they look right.

import { POINTS, type ShotCurve } from "../station/shot-curve.ts";
import { css, HEIGHT, mix, type Pattern, type Rgb } from "./pattern.ts";

/** Across the cloth. */
const THREADS = 56;
/** Along it. */
const COLUMNS = 65;
/** The waves are worked out this finely, and each thread reads them a little later than its neighbor. */
const WAVE = 160;
const STOPS = 16;
const TURN = Math.PI * 2;
/** Older shots than these don't take part. */
const OLDEST = 15;

const TEAL: Rgb = [127, 196, 180];
const TAN: Rgb = [224, 184, 152];
const VIOLET: Rgb = [196, 186, 246];
/** The back of the cloth is cooler and quieter. */
const REVERSE: Rgb = [118, 160, 214];

/** The same for the same numbers, from 0 to 1. */
const chance = (index: number, seed: number) => {
  const value = Math.sin(index * 127.1 + seed * 311.7) * 43_758.5453;
  return value - Math.floor(value);
};
const noise = (x: number, seed: number) => {
  const whole = Math.floor(x);
  const part = x - whole;
  const eased = part * part * part * (part * (part * 6 - 15) + 10);
  const from = chance(whole, seed);
  return (from + (chance(whole + 1, seed) - from) * eased) * 2 - 1;
};
/** From -1 to 1, without a rhythm that somebody could notice. */
const wander = (x: number, seed: number) => noise(x, seed) * 0.65 + noise(x * 2.13 + 7.1, seed + 1) * 0.35;
/** Spends more of its time far from the middle. */
const wide = (value: number) => (value * 2.2) / Math.sqrt(1 + (value * 2.2) ** 2);

/** With fewer points, and without its small bumps. */
function soften(curve: ArrayLike<number>): Float32Array {
  return Float32Array.from({ length: COLUMNS }, (_, column) => {
    const at = (column / (COLUMNS - 1)) * (POINTS - 1);
    let sum = 0;
    for (let near = -3; near <= 3; near++) {
      const point = Math.min(POINTS - 1, Math.max(0, Math.round(at + near)));
      sum += curve[point]! * (4 - Math.abs(near));
    }
    return sum / 16;
  });
}
const between = (values: Float32Array, at: number) => {
  const index = Math.min(values.length - 2, Math.floor(at));
  return values[index]! + (values[index + 1]! - values[index]!) * (at - index);
};

export const SILK: Pattern = {
  name: "Silk",
  shots: OLDEST,
  prepare(curves, tint) {
    const shots = curves.map(({ pressure, flow }: ShotCurve) => ({ pressure: soften(pressure), flow: soften(flow) }));
    const newest = shots[shots.length - 1]!;
    /** One of the older ones, or the only one. */
    const older = (part: number) => shots[Math.max(0, shots.length - 2 - Math.floor(part * (shots.length - 1)))]!;
    const inks = [TEAL, TAN, VIOLET].map(tint);
    const reverse = tint(REVERSE);

    const top = new Float32Array(COLUMNS);
    const bottom = new Float32Array(COLUMNS);
    const twist = new Float32Array(COLUMNS);
    const xs = new Float32Array(COLUMNS);
    const pleats = new Float32Array(COLUMNS);
    const ys = new Float32Array(THREADS * COLUMNS);
    const slow = new Float32Array(WAVE + 2);
    const quick = new Float32Array(WAVE + 2);

    return ({ canvas, width, hairline, seconds: t }) => {
      // The older shot: a slow walk through the last ones, each melting into the next.
      const era = t / 540;
      const eraPart = era - Math.floor(era);
      const melted = eraPart * eraPart * (3 - 2 * eraPart);
      const [from, to] = [older(chance(Math.floor(era), 5)), older(chance(Math.floor(era) + 1, 5))];

      // Over 20 to 60 minutes it wanders over the whole height, and grows and thins, so that nothing burns in.
      const size = 1 + 0.3 * wide(wander(t / 1500 + 2.6, 19));
      const middle = HEIGHT * (0.5 + 0.2 * wide(wander(t / 1100 + 1.25, 11)) + 0.05 * wander(t / 170, 10));
      const sway = width * 0.035 * wander(t / 260, 12);
      const tension = 0.5 + 0.5 * wander(t / 150, 15);
      const wild = 0.55 + 0.45 * wander(t / 97 + 3, 16);
      const lift = 0.5 + 0.5 * wander(t / 330, 18);
      // It's wider than the screen, and slides and stretches.
      const span = width * (1.24 + 0.1 * wide(wander(t / 800 + 4.2, 61)));
      const left = -(span - width) * (0.33 + 0.42 * wide(wander(t / 620 + 0.7, 62))) + sway;
      const pull = 0.075 * wide(wander(t / 540 + 2.1, 63));
      const pullMore = 0.03 * wide(wander(t / 430 + 5.3, 64));

      // The breath: each takes about 21s and follows the pressure of one shot, from first drop to last.
      const breath = t / 21;
      const breathPart = breath - Math.floor(breath);
      const { pressure } =
        shots[Math.max(0, shots.length - 1 - Math.floor(chance(Math.floor(breath), 7) * 12))] ?? newest;
      const swell =
        (between(pressure, breathPart * (COLUMNS - 1)) / 9) * Math.min(1, breathPart * 10, (1 - breathPart) * 10);
      const crest = -0.3 + 1.6 * breathPart;

      for (let column = 0; column < COLUMNS; column++) {
        const u = column / (COLUMNS - 1);
        const flow = from.flow[column]! + (to.flow[column]! - from.flow[column]!) * melted;
        const was = from.pressure[column]! + (to.pressure[column]! - from.pressure[column]!) * melted;
        const fromCrest = (u - crest) / 0.3;
        xs[column] = left + span * (u + pull * Math.sin(TURN * u) + pullMore * Math.sin(2 * TURN * u));
        const a = middle - (newest.pressure[column]! - 4.5) * 34 * size;
        const b = middle + (112 + (was - 4.5) * (8 - 14 * lift) + (flow - 2) * 46) * size;
        const open = 1 + swell * (0.08 + 0.3 * Math.exp(-fromCrest * fromCrest));
        top[column] = (a + b) / 2 + ((a - b) / 2) * open;
        bottom[column] = (a + b) / 2 + ((b - a) / 2) * open;
        // Where it passes a quarter turn, the cloth shows its edge and the threads meet.
        twist[column] = Math.cos(
          Math.PI * (wild * 1.05 * wander(u * 1.5 - t / 71, 21) + 0.22 * wander(u * 3.1 + t / 113, 22)),
        );
        // Threads bunch into pleats that wander across the cloth.
        pleats[column] = u * 1.3 - t / 47 + wander(u * 1.1 + t / 83, 41) * 0.6;
      }
      const slowSpan = 2.515;
      const quickSpan = 5.75;
      for (let step = 0; step <= WAVE + 1; step++) {
        slow[step] = 34 * wander((step / WAVE) * slowSpan - t / 15, 51);
        quick[step] = 13 * wild * wander((step / WAVE) * quickSpan - 0.45 - t / 6.1, 52);
      }
      for (let thread = 0; thread < THREADS; thread++) {
        const m = thread / (THREADS - 1);
        const lag = m * 0.9;
        for (let column = 0; column < COLUMNS; column++) {
          const u = column / (COLUMNS - 1);
          const place = m + 0.085 * tension * Math.sin(TURN * (m * 1.5 + pleats[column]!));
          ys[thread * COLUMNS + column] =
            top[column]! +
            (bottom[column]! - top[column]!) * (0.5 + (place - 0.5) * twist[column]!) +
            between(slow, ((u * 2.2 + lag * 0.35) / slowSpan) * WAVE) +
            between(quick, ((u * 5.3 - lag * 0.5 + 0.45) / quickSpan) * WAVE);
        }
      }

      const warm = 0.5 + 0.5 * wander(t / 700, 17);
      const shades = [0, 0.5, 1].map((m) => {
        const shade = canvas.createLinearGradient(xs[0]!, 0, xs[COLUMNS - 1]!, 0);
        for (let stop = 0; stop <= STOPS; stop++) {
          const u = stop / STOPS;
          const column = Math.round(u * (COLUMNS - 1));
          const shine = 0.5 + 0.5 * wander(u * 2.6 - t / 8 + m * 0.7, 31);
          const edge = Math.min(1, u * 9, (1 - u) * 9);
          const turned = (bottom[column]! - top[column]!) * twist[column]!;
          // Where the threads meet, each gives less light, so a pinch glows and doesn't glare.
          const pinch = 0.4 + 0.6 * Math.min(1, Math.abs(turned) / 60);
          const face = 0.5 + (0.5 * turned) / Math.sqrt(turned * turned + 400);
          const hue = Math.min(1.999, Math.max(0, ((u + (warm - 0.5) * 0.5 + (m - 0.5) * 0.16) * 2) / 1.1));
          const front = mix(inks[Math.floor(hue)]!, inks[Math.floor(hue) + 1]!, hue - Math.floor(hue));
          const light = (0.42 + 0.75 * shine * shine) * edge * pinch * (1 + 0.35 * u) * (0.6 + 0.4 * face);
          shade.addColorStop(u, css(mix(front, reverse, 0.6 * (1 - face)), Math.min(1, light)));
        }
        return shade;
      });

      canvas.globalCompositeOperation = "lighter";
      canvas.lineJoin = "round";
      canvas.lineWidth = hairline;
      // The cloth itself, very faint, or it would be only lines.
      canvas.globalAlpha = 0.12;
      canvas.fillStyle = shades[1]!;
      canvas.beginPath();
      for (let column = 0; column < COLUMNS; column++) canvas.lineTo(xs[column]!, ys[column]!);
      for (let column = COLUMNS - 1; column >= 0; column--) {
        canvas.lineTo(xs[column]!, ys[(THREADS - 1) * COLUMNS + column]!);
      }
      canvas.fill();
      // Two threads to a stroke, which takes less time.
      for (let pair = 0; pair < THREADS; pair += 2) {
        const m = pair / (THREADS - 1);
        canvas.beginPath();
        for (const thread of [pair, pair + 1]) {
          const row = thread * COLUMNS;
          canvas.moveTo(xs[0]!, ys[row]!);
          for (let column = 1; column < COLUMNS - 1; column++) {
            const [x, y] = [xs[column]!, ys[row + column]!];
            canvas.quadraticCurveTo(x, y, (x + xs[column + 1]!) / 2, (y + ys[row + column + 1]!) / 2);
          }
          canvas.lineTo(xs[COLUMNS - 1]!, ys[row + COLUMNS - 1]!);
        }
        canvas.strokeStyle = shades[m < 1 / 3 ? 0 : m < 2 / 3 ? 1 : 2]!;
        canvas.globalAlpha = Math.min(1, 0.98 - 0.26 * m + 0.14 * Math.sin(TURN * (m * 1.5 - t / 31)));
        canvas.stroke();
      }
    };
  },
};
