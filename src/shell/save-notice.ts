import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";

/** Long enough to read, and to see what went back. */
export const SHOWN_FOR_MS = 7_000;

export interface SaveNotice {
  /** Decaid refused something a moment ago, and it's back to what it was. */
  readonly isRefused: boolean;
  /** There's something that Decaid doesn't have yet. It's sent again until it does. */
  readonly isWaiting: boolean;
}

/** What to say about what Ritual keeps, when that doesn't work. */
export function createSaveNotice(kitchen: Kitchen): SaveNotice {
  const [isRefused, setIsRefused] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refused = createMemo(() => Object.values(kitchen).filter(({ saving }) => saving === "refused").length);
  const isWaiting = createMemo(() => Object.values(kitchen).some(({ saving }) => saving === "waiting"));
  createEffect(refused, (now, before = 0) => {
    if (now <= before) return;
    clearTimeout(timer);
    setIsRefused(true);
    timer = setTimeout(() => setIsRefused(false), SHOWN_FOR_MS);
  });
  onCleanup(() => clearTimeout(timer));
  return {
    get isRefused() {
      return isRefused();
    },
    get isWaiting() {
      return isWaiting();
    },
  };
}
