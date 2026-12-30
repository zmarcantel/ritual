import { Show, type ParentProps } from "solid-js";
import type { Tone } from "../theme/tone.ts";
import { toned } from "../theme/tone.ts";
import styles from "./ChoiceButton.module.css";
import { Icon, type IconName } from "./Icon.tsx";

interface Props {
  /** What it's for, such as "Coffee". */
  readonly label: string;
  /** What's chosen. */
  readonly name: string;
  readonly detail?: string | undefined;
  readonly icon?: IconName | undefined;
  /** Instead of an icon, such as the shape of a mug. */
  readonly picture?: ParentProps["children"];
  /** Beside the name, where there's no room for two lines. */
  readonly isLow?: boolean | undefined;
  /** In a form: as wide as that, with the corners of a field. */
  readonly isField?: boolean | undefined;
  /** In a list: for what's hardly ever changed. */
  readonly isQuiet?: boolean | undefined;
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
      data-low={props.isLow}
      data-field={props.isField}
      data-quiet={props.isQuiet}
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
      <Show when={props.picture}>
        <span class={styles.icon}>{props.picture}</span>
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

/** Several of them as the rows of one block. They get lower together when there's less room. */
export function ChoiceList(props: ParentProps) {
  return <div class={styles.list}>{props.children}</div>;
}
