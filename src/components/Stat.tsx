import styles from "./Stat.module.css";
import { Figure } from "./Figure.tsx";
import type { Unit } from "./quantity.ts";

interface Props {
  readonly label: string;
  readonly number: string;
  readonly unit: Unit;
  /** What to compare it with: "last 36g", or "same as last". */
  readonly note?: string;
}

/** A number with a label above it, and a quiet line below. */
export function Stat(props: Props) {
  return (
    <div class={styles.stat}>
      <small>{props.label}</small>
      <Figure number={props.number} unit={props.unit} size={34} />
      <small>{props.note}</small>
    </div>
  );
}
