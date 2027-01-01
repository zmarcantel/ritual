import { createEffect, createSignal } from "solid-js";

const [isLit, setIsLit] = createSignal(false);
/** Whether the screen is a lamp now, for a photo. `createBrightness` makes it as bright as somebody chose. */
export const isRingLit = isLit;

/** Lights the screen while `wanted` says so, and no longer than what uses it is there. */
export function createRingLight(wanted: () => boolean): void {
  createEffect(wanted, (is) => {
    setIsLit(is);
    return () => void setIsLit(false);
  });
}
