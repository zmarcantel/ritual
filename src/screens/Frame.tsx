import type { ParentProps } from "solid-js";
import styles from "./Frame.module.css";

type Content = ParentProps["children"];

interface Props extends ParentProps {
  /** Where you are, such as the steps. */
  readonly top?: Content;
  /** Two lines of words. */
  readonly notices?: Content;
  /** The next thing to do. Leave it empty while the machine runs, because Stop comes there by itself. */
  readonly next?: Content;
}

/** What every page has in the same places: what's at the top, the next thing at the bottom, and the rest between them. */
export function Frame(props: Props) {
  return (
    <div class={styles.frame}>
      <div class={styles.top}>{props.top}</div>
      <div class={styles.middle}>{props.children}</div>
      {props.notices}
      <div class={styles.next}>{props.next}</div>
    </div>
  );
}
