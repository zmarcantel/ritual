import { Show } from "solid-js";
import styles from "./TextField.module.css";

interface Props {
  /** Above it, such as "Name". */
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  /** What's typed, so that the right keyboard comes. A date is "2026-12-14". */
  readonly kind?: "text" | "number" | "date";
  /** Why it can't be this. */
  readonly problem?: string | undefined;
  readonly onInput: (value: string) => void;
}

const LONGEST = 40;

/** A name that somebody types. */
export function TextField(props: Props) {
  return (
    <label class={styles.field}>
      <span>
        {props.label}
        <Show when={props.problem}>{(problem) => <strong role="alert">{problem()}</strong>}</Show>
      </span>
      <input
        type={props.kind === "date" ? "date" : "text"}
        inputmode={props.kind === "number" ? "decimal" : undefined}
        autocomplete="off"
        maxlength={LONGEST}
        placeholder={props.placeholder}
        value={props.value}
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
    </label>
  );
}
