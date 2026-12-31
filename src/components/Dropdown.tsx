import { For } from "solid-js";
import type { ChoicesProps } from "./choices.ts";
import styles from "./Dropdown.module.css";
import { Icon } from "./Icon.tsx";

/**
 * One of many choices, or of a number that will grow. For two to five short ones, `Segments` shows them all. The list is the tablet's own,
 * so it's as large as a finger needs, and is never cut off.
 */
export function Dropdown<T extends string>(props: ChoicesProps<T>) {
  const choose = (value: string) => {
    const choice = props.choices.find((each) => each.value === value);
    if (choice) props.onChoose(choice.value);
  };
  return (
    <span class={styles.dropdown}>
      <select aria-label={props.label} value={props.chosen} onChange={(event) => choose(event.currentTarget.value)}>
        <For each={props.choices} keyed={({ value }) => value}>
          {(choice) => <option value={choice().value}>{choice().name}</option>}
        </For>
      </select>
      <Icon name="more" size={18} />
    </span>
  );
}
