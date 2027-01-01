import type { ParentProps } from "solid-js";
import styles from "./QuietLink.module.css";

/** For what few people need, beside or below what nearly everybody does. */
export function QuietLink(props: ParentProps<{ readonly onPress: () => void }>) {
  return (
    <button type="button" class={styles.link} onClick={() => props.onPress()}>
      {props.children}
    </button>
  );
}
