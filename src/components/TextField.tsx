import { Show } from "solid-js";
import styles from "./TextField.module.css";

interface Props {
  /** Above it, such as "Name". */
  readonly label: string;
  /** Where there's no room above it, or when it's clear. It's in the field while that's empty. */
  readonly isLabelHidden?: boolean;
  readonly value: string;
  readonly placeholder?: string;
  /** What's typed, so that the right keyboard comes. A date is "2026-12-14". */
  readonly kind?: "text" | "number" | "date" | "link";
  /** Why it can't be this. */
  readonly problem?: string | undefined;
  readonly onInput: (value: string) => void;
}

const LONGEST = 80;
const LONGEST_LINK = 2000;

/** A name that somebody types. */
export function TextField(props: Props) {
  return (
    <label class={styles.field}>
      <span hidden={props.isLabelHidden}>
        {props.label}
        <Show when={props.problem}>{(problem) => <strong role="alert">{problem()}</strong>}</Show>
      </span>
      <input
        type={props.kind === "date" ? "date" : "text"}
        inputmode={props.kind === "number" ? "decimal" : props.kind === "link" ? "url" : undefined}
        autocapitalize={props.kind === "link" ? "off" : undefined}
        autocomplete="off"
        maxlength={props.kind === "link" ? LONGEST_LINK : LONGEST}
        aria-label={props.isLabelHidden ? props.label : undefined}
        placeholder={props.isLabelHidden ? props.label : props.placeholder}
        value={props.value}
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
    </label>
  );
}
