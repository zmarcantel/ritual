import { Show } from "solid-js";
import type { Tone } from "../theme/tone.ts";
import { toned } from "../theme/tone.ts";
import styles from "./ChoiceButton.module.css";
import { Icon, type IconName } from "./Icon.tsx";

interface Props {
  /** What it's for, such as "Coffee". */
  readonly label: string;
  /** What's chosen. */
  readonly name: string;
  readonly detail?: string;
  readonly icon?: IconName;
  /** The color of its icon. */
  readonly tone?: Tone;
  readonly onPress: () => void;
  /** Then it's information, and looks like it. */
  readonly isLocked?: boolean;
}

/** What's chosen, and the way to choose something else. */
export function ChoiceButton(props: Props) {
  return (
    <button
      type="button"
      class={styles.choice}
      style={props.tone && toned(props.tone)}
      aria-label={`${props.label}: ${props.name}${props.isLocked ? "" : ". Change"}`}
      disabled={props.isLocked}
      onClick={() => props.onPress()}
    >
      <Show when={props.icon}>
        {(icon) => (
          <span class={styles.icon}>
            <Icon name={icon()} size={24} />
          </span>
        )}
      </Show>
      <span class={styles.text}>
        <b>{props.name}</b>
        <Show when={props.detail}>{(detail) => <small>{detail()}</small>}</Show>
      </span>
      <Show when={!props.isLocked}>
        <span class={styles.more}>
          <Icon name="more" size={18} />
        </span>
      </Show>
    </button>
  );
}
