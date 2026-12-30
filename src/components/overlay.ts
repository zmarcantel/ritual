import { onSettled } from "solid-js";
import { openOver, type Side } from "../theme/motion.ts";

const FOCUSABLE = 'button:not(:disabled), input, textarea, [tabindex="0"]';

let open = 0;
/** Whether somebody is in the middle of something that's over the page. */
export const hasOverlay = (): boolean => open > 0;

/** For a page that takes the place of another for a moment, which is still there below it. */
export function holdPage(): void {
  onSettled(() => {
    open++;
    return () => {
      open--;
    };
  });
}

/**
 * For something that opens over the page: the focus moves into it, stays in it, and goes back to where it was. Escape
 * closes it. Browsers have `<dialog>` for this, but it's drawn outside the page, so it wouldn't be scaled with it.
 */
export function createOverlay(close: () => void, from: Side) {
  let element!: HTMLElement;
  onSettled(() => {
    const before = document.activeElement;
    open++;
    element.focus();
    const leave = openOver(element, from);
    return () => {
      open--;
      leave();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  });
  return {
    ref: (it: HTMLElement) => (element = it),
    tabindex: "-1" as const,
    onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
      if (event.key !== "Tab") return;
      const all = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = all[0];
      const last = all[all.length - 1];
      const now = document.activeElement;
      const next = event.shiftKey
        ? now === first || now === element
          ? last
          : undefined
        : now === last
          ? first
          : undefined;
      // With nothing in it that can have the focus, it stays where it is.
      if (all.length === 0 || next) event.preventDefault();
      next?.focus();
    },
  };
}
