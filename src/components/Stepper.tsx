import { Match, Show, Switch, type ParentProps } from "solid-js";
import { createHold } from "./hold.ts";
import { stepped, type Range } from "./range.ts";
import { useShown } from "./shown.ts";
import styles from "./Stepper.module.css";
import { Typable } from "./Typable.tsx";
import type { Kind } from "./units.ts";
import { UnsavedDot } from "./UnsavedDot.tsx";
import type { WheelKind } from "./wheel-parts.ts";
import { WheelNumber } from "./WheelNumber.tsx";

export interface Setting {
  /** What it is, such as "Dose". */
  readonly label: string;
  readonly value: number;
  readonly kind: Kind;
  readonly range: Range;
  readonly onChange: (value: number) => void;
  /** For a time: a tap on it opens wheels. Any other number is typed. */
  readonly wheels?: WheelKind | undefined;
  /** How it's written, if that isn't simply the number: "2:00". */
  readonly write?: ((value: number) => string) | undefined;
  /** What it was, if it's been changed. */
  readonly was?: number | undefined;
  /** Whether it was changed and isn't saved, which a yellow dot shows. */
  readonly isUnsaved?: boolean | undefined;
}

/** In px. */
const NUMBER = 20;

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
  const shown = useShown(props);
  const step = (steps: number) => shown.set(stepped(shown.range, shown.value, steps));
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
  const shown = useShown(props);
  const isChanged = () => props.was !== undefined && props.was !== props.value;
  const goBack = () => props.onChange(props.was ?? props.value);
  const backTo = () => `Go back to ${text(props.was ?? 0)}`;
  const text = (value: number) => shown.written(value);
  return (
    <span class={styles.between}>
      <Switch>
        <Match when={props.showsValue && isChanged()}>
          <Changeable {...props}>
            <b>{text(props.value)}</b>
          </Changeable>
          <button type="button" class={styles.back} aria-label={backTo()} onClick={goBack}>
            <Show when={props.isUnsaved}>
              <UnsavedDot />
            </Show>
            was {text(props.was ?? 0)}
          </button>
        </Match>
        <Match when={props.showsValue}>
          <Changeable {...props}>
            <b>
              {text(props.value)}
              <Show when={props.isUnsaved}>
                <UnsavedDot />
              </Show>
            </b>
          </Changeable>
          <Show when={props.note}>{(note) => <small>{note()}</small>}</Show>
        </Match>
        <Match when={isChanged()}>
          <button type="button" class={styles.was} aria-label={backTo()} onClick={goBack}>
            was {text(props.was ?? 0)}
          </button>
        </Match>
      </Switch>
    </span>
  );
}

/** The number itself, which a tap changes. */
function Changeable(props: ParentProps<Setting>) {
  const shown = useShown(props);
  return (
    <Show
      when={props.wheels}
      fallback={
        <Typable label={props.label} value={shown.value} range={shown.range} size={NUMBER} onChange={shown.set}>
          {props.children}
        </Typable>
      }
    >
      {(wheels) => (
        <WheelNumber {...props} wheels={wheels()}>
          {props.children}
        </WheelNumber>
      )}
    </Show>
  );
}
