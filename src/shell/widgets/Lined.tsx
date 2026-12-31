import { For } from "solid-js";
import styles from "./Lined.module.css";

interface Props {
  readonly number: string;
  /** The first is what the number is of. */
  readonly lines: readonly string[];
}

/** A number on a line, and what it is below. */
export function Lined(props: Props) {
  const size = () => (props.number.length > 6 ? "long" : props.number.length > 4 ? "medium" : "short");
  return (
    <div class={styles.lined}>
      <b data-size={size()} data-hangs={/[gpqy]/.test(props.number)}>
        <span>{props.number}</span>
      </b>
      <For each={props.lines}>{(line) => <p>{line}</p>}</For>
    </div>
  );
}
