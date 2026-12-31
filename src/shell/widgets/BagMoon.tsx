import { For } from "solid-js";
import styles from "./BagMoon.module.css";

const RADIUS = 65;
/** In grams, about a shot. A big bag has a line for more, or they'd be too close. */
const gramsOfLine = (size: number) => (size > 500 ? 50 : 20);

/** A bag as a moon that wanes. Each line is about a shot, and the bright ones are still there. */
export function BagMoon(props: { readonly left: number | undefined; readonly size: number | undefined }) {
  const lines = () => {
    const size = props.size ?? Math.max(250, props.left ?? 0);
    const each = gramsOfLine(size);
    const count = Math.max(1, Math.round(size / each));
    const left = props.left === undefined ? 0 : Math.round(props.left / each);
    return Array.from({ length: count }, (_, index) => {
      const x = RADIUS - (2 * RADIUS * (index + 0.5)) / count;
      const wide = Math.max(0.1, Math.abs(x)).toFixed(2);
      const path = `M0 ${-RADIUS}A${wide} ${RADIUS} 0 0 ${x > 0 ? 1 : 0} 0 ${RADIUS}`;
      return { path, isThere: index < left };
    });
  };
  return (
    <svg viewBox="-65 -65 130 130" aria-hidden="true">
      <circle class={styles.hold} r={RADIUS} />
      <g transform="rotate(24)">
        <For each={lines()}>{(line) => <path class={line.isThere ? styles.there : styles.gone} d={line.path} />}</For>
      </g>
      <circle class={styles.edge} r={RADIUS - 1} />
    </svg>
  );
}
