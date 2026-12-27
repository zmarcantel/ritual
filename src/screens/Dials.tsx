import type { ParentProps } from "solid-js";
import styles from "./Dials.module.css";

/** Three dials beside each other, for a page that's about settings. */
export function Dials(props: ParentProps) {
  return <div class={styles.dials}>{props.children}</div>;
}
