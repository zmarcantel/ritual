import { Figure } from "./Figure.tsx";
import type { Unit } from "./quantity.ts";
import { Ring } from "./Ring.tsx";
import styles from "./TimerRing.module.css";

/** How it's going, as a color: on its way, right, a little over, or far over. */
export type Going = "onItsWay" | "right" | "over" | "tooFar";

interface Props {
  readonly size: number;
  /** As it's shown. */
  readonly number: string;
  readonly unit: Unit;
  /** What it's on its way to, such as "of 25s". */
  readonly below: string;
  /** How far it is, and where that target is, from 0 to 1. After it comes the extra time. */
  readonly part: number;
  readonly targetAt?: number | undefined;
  readonly going?: Going;
}

/** Something that's running, large enough to read from beside the machine. */
export function TimerRing(props: Props) {
  return (
    <div class={styles.timer} data-going={props.going ?? "onItsWay"}>
      <Ring
        size={props.size}
        part={props.part}
        extraFrom={props.targetAt}
        extraTo={props.targetAt === undefined ? undefined : 1}
        markAt={props.targetAt}
      >
        <Figure number={props.number} unit={props.unit} size={props.size * 0.3} />
        <span class={styles.below} style={{ "font-size": `${Math.round(props.size * 0.075)}px` }}>
          {props.below}
        </span>
      </Ring>
    </div>
  );
}
