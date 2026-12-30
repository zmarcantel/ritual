import { Figure } from "./Figure.tsx";
import type { Kind } from "./units.ts";
import { Ring } from "./Ring.tsx";
import styles from "./TimerRing.module.css";

interface Props {
  readonly size: number;
  /** As it's shown. */
  readonly number: string;
  readonly kind: Kind;
  /** What it's on its way to, such as "of 25s". */
  readonly below: string;
  /** How far it is, from 0 to 1. */
  readonly part: number;
}

/** Something that's running, large enough to read from beside the machine. */
export function TimerRing(props: Props) {
  return (
    <div class={styles.timer}>
      <Ring size={props.size} part={props.part}>
        <Figure number={props.number} kind={props.kind} size={props.size * 0.3} />
        <span class={styles.below} style={{ "font-size": `${Math.round(props.size * 0.075)}px` }}>
          {props.below}
        </span>
      </Ring>
    </div>
  );
}
