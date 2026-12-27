import styles from "./Battery.module.css";

/** How full a battery is. It's yellow when that's low. */
export function Battery(props: { readonly percent: number; readonly isLow: boolean }) {
  return (
    <span class={styles.battery} data-low={props.isLow}>
      <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden="true">
        <rect class={styles.outline} x="1" y="1" width="21" height="12" rx="3.5" />
        <rect x="3.4" y="3.4" width={(16.2 * props.percent) / 100} height="7.2" rx="1.6" />
        <path d="M24 5v4" class={styles.outline} />
      </svg>
      {props.percent}%
    </span>
  );
}
