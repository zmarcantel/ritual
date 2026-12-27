import { Show } from "solid-js";
import styles from "./Figure.module.css";
import { unitText, type Unit } from "./quantity.ts";

interface Props {
  /** As it's to be shown. `settledNumber` and `liveNumber` make one. */
  readonly number: string;
  readonly unit: Unit;
  /** How tall the number is. Its unit follows. */
  readonly size: number;
}

/** A large number with a small, quiet unit. */
export function Figure(props: Props) {
  return (
    <span class={styles.figure} style={{ "font-size": `${props.size}px` }}>
      {props.number}
      <Show when={props.unit !== "none"}>
        {/* A degree sign is small by itself. */}
        <span class={props.unit === "°" ? undefined : styles.unit}>{unitText(props.unit)}</span>
      </Show>
    </span>
  );
}
