import { POINTS, type ShotCurve } from "../station/shot-curve.ts";

const smooth = (x: number) => {
  const part = Math.min(1, Math.max(0, x));
  return part * part * (3 - 2 * part);
};

/** Made up, for somebody who hasn't made a shot yet: a fill, a rise to 9 bar, and a slow fall. */
export const MADE_UP: readonly ShotCurve[] = Array.from({ length: 12 }, (_, index) => {
  const differs = Math.sin(index * 2.4);
  const soak = 7 + 2 * differs;
  const end = 5.5 + 1.2 * Math.cos(index * 1.7);
  const curve = { pressure: new Float32Array(POINTS), flow: new Float32Array(POINTS) };
  for (let point = 0; point < POINTS; point++) {
    const at = (point / (POINTS - 1)) * 33;
    const rise = smooth((at - soak) / 5);
    const fall = smooth((at - soak - 6) / 16);
    const closes = 1 - smooth((at - 30) / 2.6);
    curve.pressure[point] = (3 * smooth((at - 3) / 3) * (1 - rise) + (8.8 + (end - 8.8) * fall) * rise) * closes;
    curve.flow[point] = (4.5 * smooth(at / 1.5) * (1 - smooth((at - 5) / 3)) + (1.1 + 1.6 * fall) * rise) * closes;
  }
  return curve;
});
