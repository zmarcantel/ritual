import { For } from "solid-js";
import styles from "./Swatches.module.css";

export interface Swatch<C extends string> {
  readonly color: C;
  /** For a screen reader. */
  readonly name: string;
}
interface Props<C extends string> {
  readonly label: string;
  readonly choices: readonly Swatch<C>[];
  readonly chosen: C | undefined;
  readonly onChoose: (color: C) => void;
}

/** One of a few colors, where a name would say less than the color. */
export function Swatches<C extends string>(props: Props<C>) {
  return (
    <div class={styles.swatches} role="group" aria-label={props.label}>
      <For each={props.choices} keyed={({ name }) => name}>
        {(choice) => (
          <button
            type="button"
            aria-label={choice().name}
            aria-pressed={choice().color === props.chosen ? "true" : "false"}
            onClick={() => props.onChoose(choice().color)}
          >
            <span style={{ "--swatch": choice().color }} />
          </button>
        )}
      </For>
    </div>
  );
}
