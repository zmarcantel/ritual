import { Match, Show, Switch, type ParentProps } from "solid-js";
import { createHold } from "./hold.ts";
import { written, type Unit } from "./quantity.ts";
import { stepped, type Range } from "./range.ts";
import styles from "./Stepper.module.css";

export interface Setting {
  /** What it is, such as "Dose". */
  readonly label: string;
  readonly value: number;
  readonly unit: Unit;
  readonly range: Range;
  readonly onChange: (value: number) => void;
  /** How it's written, if that isn't simply the number: "2:00". */
  readonly write?: ((value: number) => string) | undefined;
  /** What it was, if it's been changed. */
  readonly was?: number | undefined;
}

interface Props extends ParentProps<Setting> {
  /** Whether the number is between the buttons. Leave it out where a dial already shows it. */
  readonly showsValue?: boolean;
  /** Below that number, what it's for: "in the drink". */
  readonly note?: string;
  /** For one hand, while the other holds something. */
  readonly isLarge?: boolean;
}

/**
 * Minus and plus. Between them is what's put in it, such as a dial. Without that, it's the number, or what it was, or an
 * empty place of the same width.
 */
export function Stepper(props: Props) {
  const step = (steps: number) => {
    const next = stepped(props.range, props.value, steps);
    if (next !== props.value) props.onChange(next);
  };
  const less = createHold(() => step(-1));
  const more = createHold(() => step(1));
  const what = () => props.label.toLowerCase();
  return (
    <div class={styles.stepper} data-large={props.isLarge} role="group" aria-label={props.label}>
      <button type="button" class={styles.step} aria-label={`Less ${what()}`} {...less}>
        −
      </button>
      {props.children ?? <Between {...props} />}
      <button type="button" class={styles.step} aria-label={`More ${what()}`} {...more}>
        +
      </button>
    </div>
  );
}

function Between(props: Props) {
  const text = (value: number) => props.write?.(value) ?? written({ value, unit: props.unit });
  return (
    <span class={styles.between}>
      <Switch>
        <Match when={props.showsValue}>
          <b>{text(props.value)}</b>
          <Show when={props.note}>{(note) => <small>{note()}</small>}</Show>
        </Match>
        <Match when={props.was !== undefined && props.was !== props.value}>
          <button
            type="button"
            class={styles.was}
            aria-label={`Go back to ${text(props.was ?? 0)}`}
            onClick={() => props.onChange(props.was ?? props.value)}
          >
            was {text(props.was ?? 0)}
          </button>
        </Match>
      </Switch>
    </span>
  );
}
