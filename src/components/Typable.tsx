import type { ParentProps } from "solid-js";
import type { Range } from "./range.ts";
import styles from "./Typable.module.css";
import { longestIn, nearest, readNumber, widthIn } from "./typed.ts";
import { createTyping } from "./typing.ts";

interface Props {
  readonly label: string;
  readonly value: number;
  readonly range: Range;
  /** How tall the number is, in px. */
  readonly size: number;
  readonly onChange: (value: number) => void;
}

/**
 * A number that can be typed. The field lies over it, unseen until it's tapped, so the number can look like anything. It's always there
 * because a tablet only opens its keyboard for a field that was tapped itself.
 */
export function Typable(props: ParentProps<Props>) {
  const text = () => String(props.value);
  // Another app can have put something longer in it.
  const longest = () => {
    const expected = longestIn(props.range);
    return text().length > expected.length ? text() : expected;
  };
  const typing = createTyping({
    text,
    read(typed) {
      const value = readNumber(typed);
      if (value === undefined) return undefined;
      const allowed = nearest(props.range, value);
      return allowed === props.value ? undefined : allowed;
    },
    take: (value) => props.onChange(value),
  });
  return (
    <span class={styles.typable}>
      <span class={styles.shown}>{props.children}</span>
      <input
        class={styles.field}
        style={{ "font-size": `${props.size}px`, "--longest": `${widthIn(longest())}em` }}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        maxlength={longest().length}
        aria-label={props.label}
        value={text()}
        {...typing}
      />
    </span>
  );
}
