import { Show } from "solid-js";
import { grindOf } from "../station/grind-of.ts";
import styles from "./GrindField.module.css";
import type { Range } from "./range.ts";
import { Stepper } from "./Stepper.tsx";
import { createTyping } from "./typing.ts";

interface Props {
  /** `undefined` if nobody has said yet. */
  readonly value: string | undefined;
  readonly range: Range;
  readonly onChange: (value: string) => void;
  /** In a form: as large as the other values there. */
  readonly isLow?: boolean;
  /** What it was, if it's been changed, to go back to. */
  readonly was?: string | undefined;
}

const LONGEST = 8;

/**
 * How the grinder is set. Minus and plus are for small changes, and it can be typed too, because the first time it's a long
 * way from 0, and some grinders don't count in plain numbers.
 */
export function GrindField(props: Props) {
  // A grinder that says 2.4 in German has "2,4" on its keyboard.
  const number = () => Number.parseFloat((props.value ?? "").replace(",", ".")) || 0;
  const typing = createTyping({
    text: () => props.value ?? "",
    read(typed) {
      const text = grindOf(typed);
      return text === props.value ? undefined : text;
    },
    take: (text) => props.onChange(text),
  });
  return (
    <Stepper
      label="Grind"
      value={number()}
      kind="none"
      range={props.range}
      onChange={(value) => props.onChange(String(value))}
    >
      <span class={styles.field} data-low={props.isLow}>
        <input
          class={styles.grind}
          aria-label="Grind"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          maxlength={LONGEST}
          placeholder="Set"
          data-long={(props.value ?? "").length > 4}
          value={props.value ?? ""}
          {...typing}
        />
        <Show when={props.was !== undefined && props.was !== props.value ? props.was : undefined}>
          {(was) => (
            <button
              type="button"
              class={styles.was}
              aria-label={`Go back to ${was()}`}
              onClick={() => props.onChange(was())}
            >
              was {was()}
            </button>
          )}
        </Show>
      </span>
    </Stepper>
  );
}
