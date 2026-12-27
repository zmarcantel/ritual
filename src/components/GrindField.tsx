import { createSignal } from "solid-js";
import styles from "./GrindField.module.css";
import type { Range } from "./range.ts";
import { Stepper } from "./Stepper.tsx";

interface Props {
  /** `undefined` if nobody has said yet. */
  readonly value: string | undefined;
  readonly range: Range;
  readonly onChange: (value: string) => void;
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
  function finish(input: HTMLInputElement): void {
    setIsTyping(false);
    const text = input.value.trim().replace(/^(\d+),(\d+)$/, "$1.$2");
    if (text !== "" && text !== props.value) props.onChange(text);
    else input.value = props.value ?? "";
  }
  return (
    <Stepper
      label="Grind"
      value={number()}
      unit="none"
      range={props.range}
      onChange={(value) => props.onChange(String(value))}
    >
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
          setIsTyping(true);
          event.currentTarget.select();
        }}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        onBlur={(event) => finish(event.currentTarget)}
      />
    </Stepper>
  );
}
