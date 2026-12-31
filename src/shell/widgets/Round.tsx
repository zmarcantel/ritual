import { For, Show, type ParentProps } from "solid-js";
import styles from "./Round.module.css";

interface Props extends ParentProps {
  /** What the drawing says, in one word or number. */
  readonly number: string | undefined;
  readonly lines: readonly string[];
}

/** A round drawing, with what it means below it. Where there's less height, that's beside it. */
export function Round(props: Props) {
  return (
    <div class={styles.round}>
      <div class={styles.drawing}>{props.children}</div>
      <div class={styles.words}>
        <Show when={props.number}>{(number) => <b>{number()}</b>}</Show>
        <For each={props.lines}>{(line) => <p>{line}</p>}</For>
      </div>
    </div>
  );
}
