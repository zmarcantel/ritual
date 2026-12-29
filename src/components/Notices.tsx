import { For, type ParentProps } from "solid-js";
import styles from "./Notices.module.css";

type Content = ParentProps["children"];

interface Props {
  /** Each has a place of its own, so leave one empty instead of moving the other up. */
  readonly lines: readonly [Content, Content];
  readonly left?: Content;
  /** Reset, usually. */
  readonly right?: Content;
  /** At the left of the next thing to do, and not above it. Then the lines are first, and the buttons after them. */
  readonly isBeside?: boolean | undefined;
}

/** Two lines above the next thing to do. They always take the same height, so that nothing around them moves when one comes or goes. */
export function Notices(props: Props) {
  return (
    <div class={styles.notices} data-beside={props.isBeside}>
      <div class={styles.side}>{props.left}</div>
      <div class={styles.lines} role="status">
        <For each={props.lines}>{(line) => <p>{line}</p>}</For>
      </div>
      <div class={styles.side}>{props.right}</div>
    </div>
  );
}
