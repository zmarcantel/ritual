import { onSettled } from "solid-js";
import type { Sleeping } from "./asleep.ts";
import styles from "./DimScreen.module.css";

/**
 * Over the page while the machine sleeps and the screensaver is off. The page is so dim then that nobody sees what they would
 * press, so the first tap only makes it bright.
 *
 * It waits for the click, which is the last thing that comes of a tap. If it went when the finger lifts, the click would land
 * on a button of the page.
 */
export function DimScreen(props: { readonly sleeping: Sleeping }) {
  let cover!: HTMLButtonElement;
  onSettled(() => cover.focus());
  return (
    <button
      type="button"
      class={styles.cover}
      aria-label="Brighten the screen"
      ref={cover}
      onClick={() => props.sleeping.leave()}
    />
  );
}
