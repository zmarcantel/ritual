import styles from "./Switch.module.css";

interface Props {
  /** What's true when it's on, such as "Stop automatically". */
  readonly label: string;
  /** When the words beside it already say it. A screen reader still gets it. */
  readonly hidesLabel?: boolean;
  /** When it decides what the rest of the page says. */
  readonly isLarge?: boolean;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}

/** For something that's on or off. It works at once. */
export function Switch(props: Props) {
  return (
    <button
      type="button"
      class={styles.switch}
      role="switch"
      data-large={props.isLarge}
      aria-label={props.hidesLabel ? props.label : undefined}
      aria-checked={props.isOn ? "true" : "false"}
      onClick={() => props.onChange(!props.isOn)}
    >
      <span class={styles.groove} />
      {props.hidesLabel ? "" : props.label}
    </button>
  );
}
