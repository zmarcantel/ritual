import { createEffect, createSignal } from "solid-js";

const [isLater, setIsLater] = createSignal(false);

/** Whether it's too soon for Stop. There's only ever one page with something to stop. */
export const isStopLater = isLater;

/** For a page that says when to stop: until then, Stop is only an outline. It works all the same. */
export function useStopLater(isTooSoon: () => boolean): void {
  createEffect(isTooSoon, (now) => {
    setIsLater(now);
    return () => setIsLater(false);
  });
}
