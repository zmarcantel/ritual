import { For } from "solid-js";
import type { ChoicesProps } from "./choices.ts";
import styles from "./Segments.module.css";

interface Props<T extends string> extends ChoicesProps<T> {
  /** For tabs, which say what page you're on. The chosen one has the color of what it's about. */
  readonly isFilled?: boolean;
}

/** Two to five short choices that belong together, such as oz or ml. */
export function Segments<T extends string>(props: Props<T>) {
  return (
    <div class={styles.segments} data-filled={props.isFilled} role="group" aria-label={props.label}>
      <For each={props.choices}>
        {(choice) => (
          <button
            type="button"
            aria-pressed={choice.value === props.chosen ? "true" : "false"}
            onClick={() => props.onChoose(choice.value)}
          >
            {choice.name}
          </button>
        )}
      </For>
    </div>
  );
}
