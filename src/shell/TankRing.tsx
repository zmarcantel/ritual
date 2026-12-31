import { For } from "solid-js";
import styles from "./TankRing.module.css";

/** In the drawing's own units. */
const SIZE = 130;
const RADIUS = SIZE / 2;
/** A line for each tenth. */
const LINES = 10;
const POINTS = 24;

/** A wave from one side of the circle to the other, this far above its bottom. */
function wave(above: number, height: number, phase: number): string {
  const y = RADIUS - above;
  const half = Math.sqrt(Math.max(0, RADIUS ** 2 - y ** 2));
  return Array.from({ length: POINTS + 1 }, (_, index) => {
    const x = -half + (2 * half * index) / POINTS;
    const swing = height * Math.sin((x / SIZE) * 9.5 + phase);
    return `${index ? "L" : "M"}${x.toFixed(1)} ${(y + swing).toFixed(1)}`;
  }).join("");
}

/** The tank from the side, as a circle. `filled` is from 0 to 1. */
export function TankRing(props: { readonly filled: number }) {
  const surface = () => Math.min(0.96, props.filled) * SIZE;
  const below = () =>
    Array.from({ length: LINES }, (_, index) => ((index + 1) * SIZE) / LINES)
      .filter((above) => above < surface() - 5)
      // The deeper it is, the calmer.
      .map((above) => wave(above, 1.2 * Math.exp((above - surface()) / 16), (surface() - above) * 0.12));
  return (
    <svg class={styles.ring} viewBox={`${-RADIUS} ${-RADIUS} ${SIZE} ${SIZE}`} aria-hidden="true">
      <circle class={styles.hold} r={RADIUS} />
      <g class={styles.waterLines}>
        <For each={below()}>{(line) => <path d={line} />}</For>
        <path class={styles.surface} d={surface() > 3 ? wave(surface(), 1.7, 0) : ""} />
      </g>
      <circle class={styles.edge} r={RADIUS - 1} />
    </svg>
  );
}
