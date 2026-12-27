import styles from "./Switch.module.css";

interface Props {
  /** What's true when it's on, such as "Stop automatically". */
  readonly label: string;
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
      aria-checked={props.isOn ? "true" : "false"}
      onClick={() => props.onChange(!props.isOn)}
    >
      <span class={styles.groove} />
      {props.label}
    </button>
  );
}
