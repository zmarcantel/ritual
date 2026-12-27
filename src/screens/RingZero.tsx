import styles from "./RingZero.module.css";

/** Further below 0 than this, in g, something was taken off. Closer is a scale that drifts. */
const TAKEN_OFF = 2;

/** Whether something that was zeroed isn't on the scale any more, such as the cup with the beans. */
export const isTakenOff = (weight: number | undefined): boolean => weight !== undefined && weight < -TAKEN_OFF;

/** All of a ring's middle is Zero then, because a number below 0 helps nobody. The top bar has it. */
export function RingZero(props: { readonly ring: number; readonly isBusy: boolean; readonly onPress: () => void }) {
  return (
    <button
      type="button"
      class={styles.zero}
      style={{ width: `${props.ring - 50}px`, height: `${props.ring - 50}px` }}
      disabled={props.isBusy}
      onClick={() => props.onPress()}
    >
      Zero
    </button>
  );
}
