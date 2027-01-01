import type { ParentProps } from "solid-js";
import { toned, type Tone } from "../theme/tone.ts";
import styles from "./Pill.module.css";

interface Props extends ParentProps {
  readonly onPress: () => void;
  /** The one that matters most in its group. There's at most one. */
  readonly isMain?: boolean;
  /** For something that can't wait to be noticed but belongs to no kind of work, such as reconnecting the scale. */
  readonly isUrgent?: boolean;
  /** It goes past a warning, or takes away something that can't be brought back. */
  readonly isRisky?: boolean;
  /**
   * What it's about: something of another kind that it goes to, such as Milk, or the dials beside it that it saves. If it isn't the main
   * one, only its edge has the color.
   */
  readonly tone?: Tone;
  readonly isDisabled?: boolean;
  /** For a screen reader, when what's on it doesn't say what it does. It has to have those words in it too. */
  readonly label?: string;
}

/** A small round button, for everything that isn't the next thing to do. */
export function Pill(props: Props) {
  return (
    <button
      type="button"
      class={styles.pill}
      style={props.tone && toned(props.tone)}
      data-look={
        props.isUrgent ? "urgent" : props.isRisky ? "risky" : props.isMain ? "main" : props.tone ? "edged" : undefined
      }
      aria-label={props.label}
      disabled={props.isDisabled}
      onClick={() => props.onPress()}
    >
      {props.children}
    </button>
  );
}
