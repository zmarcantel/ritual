import { Show, type ParentProps } from "solid-js";
import styles from "./Message.module.css";

/** One line at the bottom, at the left of the way on, with what can be done about it. */
export function Message(props: ParentProps<{ readonly text: string | undefined; readonly isLeaving?: boolean }>) {
  return (
    <div class={styles.message}>
      <p role="status">
        <Show when={props.text}>{(text) => <span data-leaving={props.isLeaving}>{text()}</span>}</Show>
      </p>
      {props.children}
    </div>
  );
}
