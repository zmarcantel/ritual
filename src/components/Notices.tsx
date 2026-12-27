import { For, type ParentProps } from "solid-js";
import styles from "./Notices.module.css";

type Content = ParentProps["children"];

interface Props {
  /** Each has a place of its own, so leave one empty instead of moving the other up. */
  readonly lines: readonly [Content, Content];
  readonly left?: Content;
  /** Reset, usually. */
  readonly right?: Content;
}

/** Two lines above the next thing to do. They always take the same height, so that nothing moves when one comes or goes. */
export function Notices(props: Props) {
  return (
    <div class={styles.notices}>
      <div class={styles.side}>{props.left}</div>
      <div class={styles.lines} role="status">
        <For each={props.lines}>{(line) => <p>{line}</p>}</For>
      </div>
      <div class={styles.side}>{props.right}</div>
    </div>
  );
}
