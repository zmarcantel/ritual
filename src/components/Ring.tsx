import { Show, type ParentProps } from "solid-js";
import styles from "./Ring.module.css";
import { arc, pointAt, RING_INSET } from "./ring-shape.ts";

interface Props extends ParentProps {
  readonly size: number;
  /** A quiet line below what's in it, such as "of 18g". */
  readonly below?: string | undefined;
  /** How much of it is filled, from 0 to 1. */
  readonly part: number;
  /** A second color after that, up to here, such as a steam timer's extra time. */
  readonly extraTo?: number | undefined;
  /** Where that begins, if it isn't right after what's filled. */
  readonly extraFrom?: number | undefined;
  /** A small mark across it, such as where the usual time is. */
  readonly markAt?: number | undefined;
}

/** A number on its way to a target. What's in it goes in the middle. */
export function Ring(props: Props) {
  const filled = () => Math.min(1, props.part);
  const mark = (at: number) => {
    const inner = pointAt(props.size, at, -9);
    const outer = pointAt(props.size, at, 9);
    return `M${inner.x} ${inner.y}L${outer.x} ${outer.y}`;
  };
  return (
    <div class={styles.ring} style={{ width: `${props.size}px`, height: `${props.size}px` }}>
      <svg width={props.size} height={props.size} aria-hidden="true">
        <circle class={styles.disc} cx={props.size / 2} cy={props.size / 2} r={props.size / 2 - RING_INSET - 12} />
        <path class={styles.track} d={arc(props.size, 0, 1)} />
        <Show when={props.extraTo !== undefined && props.extraTo > props.part ? props.extraTo : undefined}>
          {(end) => (
            <path
              class={styles.extra}
              d={arc(props.size, Math.max(filled(), props.extraFrom ?? 0), Math.min(1, end()))}
            />
          )}
        </Show>
        {/* A line without a length would still show its round ends. */}
        <Show when={filled() > 0}>
          <path class={styles.fill} d={arc(props.size, 0, Math.max(0.004, filled()))} />
        </Show>
        <Show when={props.markAt !== undefined}>
          <path class={styles.mark} d={mark(props.markAt ?? 0)} />
        </Show>
      </svg>
      <div class={styles.middle}>
        {props.children}
        <Show when={props.below}>{(text) => <small>{text()}</small>}</Show>
      </div>
    </div>
  );
}
