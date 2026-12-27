import { For, Show } from "solid-js";
import type { ChoicesProps } from "./choices.ts";
import styles from "./ChoiceRow.module.css";
import { Icon } from "./Icon.tsx";

interface Props<T extends string> extends ChoicesProps<T> {
  /** Lower once a drink is under way, and taller with a second line. */
  readonly height?: "low" | "normal" | "tall";
  /** While the machine runs. */
  readonly isLocked?: boolean;
}

/** A row across the page, for drinks, teas and cleaning. It scrolls sideways when there are too many. */
export function ChoiceRow<T extends string>(props: Props<T>) {
  return (
    <div class={styles.row} role="group" aria-label={props.label} data-height={props.height ?? "normal"}>
      <For each={props.choices}>
        {(choice) => (
          <button
            type="button"
            aria-pressed={choice.value === props.chosen ? "true" : "false"}
            disabled={props.isLocked}
            onClick={() => props.onChoose(choice.value)}
          >
            <Show when={choice.icon}>{(icon) => <Icon name={icon()} size={24} />}</Show>
            <span>
              {choice.name}
              <Show when={choice.detail}>{(detail) => <small>{detail()}</small>}</Show>
            </span>
          </button>
        )}
      </For>
    </div>
  );
}
