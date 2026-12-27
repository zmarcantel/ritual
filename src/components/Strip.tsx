import { Show, type ParentProps } from "solid-js";
import { Icon } from "./Icon.tsx";
import styles from "./Strip.module.css";

/** A bar across the page for something that isn't part of the step. Its buttons go in `actions`. Without `onClose` it stays, for what has to be dealt with. */
export function Strip(
  props: ParentProps<{ readonly actions?: ParentProps["children"]; readonly onClose?: () => void }>,
) {
  return (
    <div class={styles.strip} role="status">
      <p>{props.children}</p>
      {props.actions}
      <Show when={props.onClose}>
        <button type="button" aria-label="Close" onClick={() => props.onClose?.()}>
          <Icon name="close" size={20} />
        </button>
      </Show>
    </div>
  );
}
