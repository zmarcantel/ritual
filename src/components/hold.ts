import { onSettled } from "solid-js";

/** How long to hold before it repeats, and how often it does then. */
export const REPEAT_AFTER_MS = 450;
export const REPEAT_EVERY_MS = 80;

/**
 * For a button that acts as soon as it's touched, and again while it's held. Give the button all of what this returns.
 * A keyboard presses it through `onClick`, which a finger would too, a moment after it has already acted.
 */
export function createHold(act: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(timer);
  const repeat = () => {
    act();
    timer = setTimeout(repeat, REPEAT_EVERY_MS);
  };
  // It may be gone before the finger is, such as when the machine starts.
  onSettled(() => stop);
  return {
    onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return;
      stop();
      act();
      timer = setTimeout(repeat, REPEAT_AFTER_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick(event: MouseEvent) {
      if (event.detail === 0) act();
    },
  };
}
