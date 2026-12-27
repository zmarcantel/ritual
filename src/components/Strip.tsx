import type { ParentProps } from "solid-js";
import { Icon } from "./Icon.tsx";
import styles from "./Strip.module.css";

/** A bar across the page for something that isn't part of the step. Its buttons go in `actions`, and it can always be closed. */
export function Strip(
  props: ParentProps<{ readonly actions?: ParentProps["children"]; readonly onClose: () => void }>,
) {
  return (
    <div class={styles.strip} role="status">
      <p>{props.children}</p>
      {props.actions}
      <button type="button" aria-label="Close" onClick={() => props.onClose()}>
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}
