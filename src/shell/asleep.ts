import { createEffect, createMemo, createSignal, onCleanup, onSettled, untrack } from "solid-js";
import type { Station } from "../station/station.ts";

/** Whoever opened Ritual while the machine sleeps may only want to change something. */
export const BACK_AFTER_MS = 60_000;
/** A tap could have been somebody who's wiping the screen. */
export const ASKS_FOR_MS = 10_000;

export type Screen =
  /** The usual one. */
  | "awake"
  | "asleep"
  /** Somebody touched it, and it says what they can do. */
  | "asking";

export interface Sleeping {
  readonly screen: Screen;
  /** One tap. */
  ask(): void;
  /** Back to the usual one, without waking the machine. */
  leave(): void;
}

/**
 * When the screensaver is on, or the screen only dim if there's none. It comes at once when the machine goes to sleep, and goes when it wakes. While nothing is known
 * about the machine, such as when it's gone for a moment, nothing changes: it would light up a dark kitchen.
 *
 * It also tells Decaid when somebody touches the screen, or the machine would go to sleep in front of them. `countsTouches` says when not to:
 * closing a notice that the machine will sleep must never put off that sleep.
 */
export function createSleeping(station: Station, countsTouches: () => boolean = () => true): Sleeping {
  const [screen, setScreen] = createSignal<Screen>("awake");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const isAsleep = createMemo(() => {
    const state = station.machine?.readings?.state;
    return state && state.type === "sleeping";
  });

  function show(now: Screen): void {
    clearTimeout(timer);
    setScreen(now);
    if (now === "asking") timer = setTimeout(() => show("asleep"), ASKS_FOR_MS);
  }
  function comeBackLater(): void {
    clearTimeout(timer);
    timer = setTimeout(() => show("asleep"), BACK_AFTER_MS);
  }

  let was: boolean | undefined;
  createEffect(
    () => isAsleep(),
    (is) => {
      if (is === undefined) return;
      if (!is) show("awake");
      else if (was === false) show("asleep");
      // It was asleep before Ritual was opened.
      else if (was === undefined) comeBackLater();
      was = is;
    },
  );

  const touch = () => {
    const now = untrack(() => ({ screen: screen(), isAsleep: isAsleep() }));
    if (now.isAsleep === false) {
      if (untrack(countsTouches)) station.rest.touched();
    } else if (now.isAsleep && now.screen === "awake") comeBackLater();
  };
  onSettled(() => {
    addEventListener("pointerdown", touch, { capture: true });
    return () => removeEventListener("pointerdown", touch, { capture: true });
  });
  onCleanup(() => clearTimeout(timer));

  return {
    get screen() {
      return screen();
    },
    ask: () => show("asking"),
    leave() {
      show("awake");
      comeBackLater();
    },
  };
}
