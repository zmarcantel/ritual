import { createSignal, onCleanup, Show, untrack } from "solid-js";
import { grindOf } from "../station/grind-of.ts";
import styles from "./GrindField.module.css";
import type { Range } from "./range.ts";
import { Stepper } from "./Stepper.tsx";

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
  const [isTyping, setIsTyping] = createSignal(false);
  // A grinder that says 2.4 in German has "2,4" on its keyboard.
  const number = () => Number.parseFloat((props.value ?? "").replace(",", ".")) || 0;
  /** The field, while somebody types in it. */
  let typing: HTMLInputElement | undefined;
  /** What was typed, if that's something new. */
  const typedIn = (input: HTMLInputElement): string | undefined => {
    const text = grindOf(input.value);
    return text === props.value ? undefined : text;
  };
  function finish(input: HTMLInputElement): void {
    typing = undefined;
    setIsTyping(false);
    const text = typedIn(input);
    if (text === undefined) input.value = props.value ?? "";
    else props.onChange(text);
  }
  // The page can change under the keyboard, when a shot starts at the group head. Safari doesn't say then that the field lost
  // its focus, and Chrome does. Nothing can be changed while Solid takes the page away, so it's done right after.
  onCleanup(() => {
    const text = typing && untrack(() => typedIn(typing!));
    const { onChange } = props;
    typing = undefined;
    if (text !== undefined) queueMicrotask(() => onChange(text));
  });
  return (
    <Stepper
      label="Grind"
      value={number()}
      unit="none"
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
          data-long={(props.value ?? "").length > 4 && !isTyping()}
          value={props.value ?? ""}
          onFocus={(event) => {
            typing = event.currentTarget;
            setIsTyping(true);
            event.currentTarget.select();
          }}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          onBlur={(event) => finish(event.currentTarget)}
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
