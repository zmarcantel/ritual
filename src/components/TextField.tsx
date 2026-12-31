import { Match, Show, Switch } from "solid-js";
import { Suggesting, type Suggest } from "./Suggesting.tsx";
import styles from "./TextField.module.css";

interface Props {
  /** Above it, such as "Name". */
  readonly label: string;
  /** Where there's no room above it, or when it's clear. It's in the field while that's empty. */
  readonly isLabelHidden?: boolean;
  readonly value: string;
  readonly placeholder?: string;
  /**
   * What's typed, so that the right keyboard comes. A date is "2026-12-14", and notes can have several lines.
   * `exact` is no words, such as a username, so the keyboard leaves it alone. `secret` can't be read either.
   */
  readonly kind?: "text" | "number" | "date" | "link" | "notes" | "exact" | "secret";
  /** Why it can't be this. */
  readonly problem?: string | undefined;
  /** What may be meant, in a list below it. Anything else can be typed too. */
  readonly suggest?: Suggest | undefined;
  /** For `suggest`: there can be several, with commas between them. */
  readonly isList?: boolean;
  /** For `suggest`: they're there before anybody types. */
  readonly suggestsAtOnce?: boolean;
  readonly onInput: (value: string) => void;
}

const LONGEST = 80;
const LONGEST_LINK = 2000;
const LONGEST_NOTES = 2000;

/** Something that somebody types. */
export function TextField(props: Props) {
  const isExact = () => props.kind === "link" || props.kind === "exact" || props.kind === "secret";
  return (
    <label class={styles.field}>
      <span hidden={props.isLabelHidden}>
        {props.label}
        <Show when={props.problem}>{(problem) => <strong role="alert">{problem()}</strong>}</Show>
      </span>
      <Switch>
        <Match when={props.suggest}>
          {(suggest) => (
            <Suggesting
              value={props.value}
              suggest={suggest()}
              isList={props.isList ?? false}
              opensAtOnce={props.suggestsAtOnce ?? false}
              isLong={props.kind === "notes"}
              maxLength={props.kind === "notes" ? LONGEST_NOTES : LONGEST}
              placeholder={props.isLabelHidden ? props.label : props.placeholder}
              onInput={(value) => props.onInput(value)}
            />
          )}
        </Match>
        <Match when={props.kind === "notes"}>
          <textarea
            rows={2}
            maxlength={LONGEST_NOTES}
            aria-label={props.isLabelHidden ? props.label : undefined}
            placeholder={props.isLabelHidden ? props.label : props.placeholder}
            value={props.value}
            onInput={(event) => props.onInput(event.currentTarget.value)}
          />
        </Match>
        <Match when={true}>
          <input
            type={props.kind === "date" ? "date" : props.kind === "secret" ? "password" : "text"}
            inputmode={props.kind === "number" ? "decimal" : props.kind === "link" ? "url" : undefined}
            autocapitalize={isExact() ? "off" : undefined}
            autocorrect={isExact() ? "off" : undefined}
            spellcheck={isExact() ? "false" : undefined}
            autocomplete={props.kind === "secret" ? "new-password" : "off"}
            maxlength={isExact() ? LONGEST_LINK : LONGEST}
            aria-label={props.isLabelHidden ? props.label : undefined}
            placeholder={props.isLabelHidden ? props.label : props.placeholder}
            value={props.value}
            onInput={(event) => props.onInput(event.currentTarget.value)}
          />
        </Match>
      </Switch>
    </label>
  );
}
