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
  /** The color of its circle, if it's about something else than the page. */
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
        {(step, index) => (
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
              <span class={styles.circle} aria-hidden="true">
                {symbol(step().state, index())}
              </span>
              <span class={styles.name}>
                {step().name}
                <Show when={step().result}>{(result) => <small> {result()}</small>}</Show>
              </span>
            </button>
          </li>
        )}
      </For>
    </ol>
  );
}

const toneOf = (tone: Tone | undefined) => (tone ? toned(tone) : undefined);

function symbol(state: StepState, index: number): string {
  switch (state) {
    case "ahead":
    case "now":
      return String(index + 1);
    case "done":
      return "✓";
    case "untouched":
      return "=";
    case "skipped":
      return "–";
  }
}
