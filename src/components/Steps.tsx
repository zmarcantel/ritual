import { For, Show } from "solid-js";
import { toned, type Tone } from "../theme/tone.ts";
import styles from "./Steps.module.css";

/** How far a step is. `untouched` was passed without changing anything, so it's as usual. */
export type StepState = "ahead" | "now" | "done" | "untouched" | "skipped";

export interface Step<T extends string> {
  readonly value: T;
  readonly name: string;
  readonly state: StepState;
  /** What's planned, and then what happened: "36g", and then "36.3g in 28s". */
  readonly result: string;
  /** Whether it can be opened, to look back at or to go ahead to. */
  readonly canOpen: boolean;
  /** The color of its outline, if it's about something else than the page. */
  readonly tone?: Tone;
}

interface Props<T extends string> {
  readonly steps: readonly Step<T>[];
  /** The one on screen, which isn't always the one that's under way. */
  readonly open: T;
  readonly onOpen: (value: T) => void;
}

/** Where you are in making a drink. */
export function Steps<T extends string>(props: Props<T>) {
  return (
    <ol class={styles.steps}>
      <For each={props.steps} keyed={(step) => step.value}>
        {(step) => (
          <li
            style={toneOf(step().tone)}
            data-state={step().state}
            aria-current={step().state === "now" ? "step" : undefined}
          >
            <button
              type="button"
              disabled={!step().canOpen}
              aria-pressed={step().value === props.open ? "true" : "false"}
              onClick={() => props.onOpen(step().value)}
            >
              <span class={styles.name}>
                <Show when={SYMBOLS[step().state]}>{(symbol) => <i aria-hidden="true">{symbol()}</i>}</Show>
                {step().name}
              </span>
              <Show when={step().result}>{(result) => <small> {result()}</small>}</Show>
            </button>
          </li>
        )}
      </For>
    </ol>
  );
}

const toneOf = (tone: Tone | undefined) => (tone ? toned(tone) : undefined);

/** Before the name. The line between them already says in which order they come, so there are no numbers. */
const SYMBOLS: Readonly<Record<StepState, string | undefined>> = {
  ahead: undefined,
  now: undefined,
  done: "✓",
  untouched: "=",
  skipped: "–",
};
