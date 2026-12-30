import { Show, type ParentProps } from "solid-js";
import styles from "./Ring.module.css";
import { arc, RING_INSET } from "./ring-shape.ts";

interface Props extends ParentProps {
  readonly size: number;
  /** A quiet line below what's in it, such as "of 18g". */
  readonly below?: string | undefined;
  /** How much of it is filled, from 0 to 1. */
  readonly part: number;
}

/** A number on its way to a target. What's in it goes in the middle. */
export function Ring(props: Props) {
  const filled = () => Math.min(1, props.part);
  return (
    <div class={styles.ring} style={{ width: `${props.size}px`, height: `${props.size}px` }}>
      <svg width={props.size} height={props.size} aria-hidden="true">
        <circle class={styles.disc} cx={props.size / 2} cy={props.size / 2} r={props.size / 2 - RING_INSET - 12} />
        <path class={styles.track} d={arc(props.size, 0, 1)} />
        {/* A line without a length would still show its round ends. */}
        <Show when={filled() > 0}>
          <path class={styles.fill} d={arc(props.size, 0, Math.max(0.004, filled()))} />
        </Show>
      </svg>
      <div class={styles.middle}>
        {props.children}
        <Show when={props.below}>{(text) => <small>{text()}</small>}</Show>
      </div>
    </div>
  );
}
