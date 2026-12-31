import { For, Match, Show, Switch } from "solid-js";
import type { Upkeep } from "../../kitchen/upkeep.ts";
import styles from "./UpkeepRing.module.css";

const RADIUS = 59;
/** With more than this, a piece for each day would be too small to see. */
const MOST_PIECES = 31;

/** A part of the ring, in turns from the top. */
function arc(from: number, to: number): string {
  const at = (turn: number) => {
    const angle = turn * 2 * Math.PI;
    return `${(RADIUS * Math.sin(angle)).toFixed(2)} ${(-RADIUS * Math.cos(angle)).toFixed(2)}`;
  };
  return `M${at(from)}A${RADIUS} ${RADIUS} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}`;
}

/** Without a reminder, `every` is `undefined`, and the ring has no pieces. */
export type RingUpkeep = Pick<Upkeep, "days" | "isDue" | "isLate"> & { readonly every: number | undefined };

/** A piece for each day until it's due. Those that have passed are thick. When it's due the ring is whole, and when it's late it's filled. */
export function UpkeepRing(props: { readonly upkeep: RingUpkeep }) {
  const isDone = () => props.upkeep.days === 0;
  const pieces = (): readonly { readonly path: string; readonly hasPassed: boolean }[] => {
    const { every, days = 0 } = props.upkeep;
    if (every === undefined) return [];
    if (every > MOST_PIECES) {
      const now = Math.max(0.01, days / every);
      return [
        { path: arc(now, 0.999), hasPassed: false },
        { path: arc(0, now), hasPassed: days > 0 },
      ];
    }
    const gap = (every > 14 ? 4 : 9) / 360;
    return Array.from({ length: every }, (_, index) => ({
      path: arc(index / every + gap / 2, (index + 1) / every - gap / 2),
      hasPassed: index < days,
    }));
  };
  return (
    <svg viewBox="-65 -65 130 130" aria-hidden="true">
      <Switch>
        <Match when={props.upkeep.isLate}>
          <circle class={styles.late} r="64" />
        </Match>
        <Match when={props.upkeep.isDue}>
          <circle class={styles.hold} r="65" />
          <circle class={styles.passed} r={RADIUS} />
        </Match>
        <Match when={props.upkeep.every === 1 || props.upkeep.every === undefined}>
          <circle class={styles.hold} r="65" />
          <circle class={styles.ahead} r={RADIUS} />
        </Match>
        <Match when={true}>
          <circle class={styles.hold} r="65" />
          <For each={pieces()}>
            {(piece) => <path class={piece.hasPassed ? styles.passed : styles.ahead} d={piece.path} />}
          </For>
        </Match>
      </Switch>
      <Show
        when={isDone()}
        fallback={
          <g class={styles.shower} data-late={props.upkeep.isLate}>
            <path class={styles.head} d="M-24 -20H24" />
            <path class={styles.drops} d="M-16 -5V6M0 -5V6M16 -5V6M-16 20V25M0 20V31M16 20V25" />
          </g>
        }
      >
        <path class={styles.check} d="M-20 2L-6 16L22 -15" />
      </Show>
    </svg>
  );
}
