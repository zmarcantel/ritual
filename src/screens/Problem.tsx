import { Show } from "solid-js";
import styles from "./Problem.module.css";

/** Why a form wasn't saved, beside its buttons. */
export function Problem(props: { readonly text: string | undefined }) {
  return (
    <Show when={props.text}>
      {(text) => (
        <span class={styles.problem} role="alert">
          {text()}
        </span>
      )}
    </Show>
  );
}
