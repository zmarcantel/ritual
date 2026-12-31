import type { ParentProps } from "solid-js";
import styles from "./PhoneSteps.module.css";

/** Numbered steps, each a `li`, for what somebody does in another app and then pastes. On a phone's page, and in a sheet on the tablet. */
export function PhoneSteps(props: ParentProps) {
  return <ol class={styles.steps}>{props.children}</ol>;
}
