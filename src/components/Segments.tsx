import { For } from "solid-js";
import type { ChoicesProps } from "./choices.ts";
import styles from "./Segments.module.css";

/** Two to five short choices that belong together, such as oz or ml. */
export function Segments<T extends string>(props: ChoicesProps<T>) {
  return (
    <div class={styles.segments} role="group" aria-label={props.label}>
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
