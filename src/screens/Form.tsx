import type { ParentProps } from "solid-js";
import styles from "./Form.module.css";

/** What's in a sheet with a form. */
export function Form(props: ParentProps) {
  return <div class={styles.form}>{props.children}</div>;
}

/** Says what the next thing is for, when it can't say that itself. */
export function FormCaption(props: ParentProps) {
  return <div class={styles.caption}>{props.children}</div>;
}

/** A few words, and what they're about at the other end. */
export function FormLine(props: ParentProps) {
  return <div class={styles.line}>{props.children}</div>;
}

/** Something beside the form that can help fill it in. What's first has all the room, and the rest are buttons. */
export function FormPanel(props: ParentProps) {
  return <div class={styles.panel}>{props.children}</div>;
}
