import { createEffect, onCleanup, onSettled } from "solid-js";
import { isMaking } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";

/** Whoever comes back after this long most likely isn't going on with the same drink. */
export const BREAK_MS = 15 * 60_000;
const LOOK_EVERY_MS = 30_000;
/** In grams. A scale that's left alone can drift by less. */
const TOUCHED = 2;
/** The time of the last use, so that closing Ritual overnight is a break too. */
export const LAST_USE_KEY = "ritual.lastUse";

/**
 * Calls `onBreak` once nobody has touched the screen, the machine or the scale for `BREAK_MS`. It goes by the time of day,
 * because a tablet that sleeps doesn't count.
 */
export function noticeBreaks(station: Station, onBreak: () => void): void {
  let isRunning = false;
  let lastUse = readLastUse() ?? Date.now();
  let hadBreak = false;

  function look(): void {
    const now = Date.now();
    // Also when somebody has set the clock back.
    if (isRunning || now < lastUse) lastUse = now;
    if (hadBreak || now - lastUse < BREAK_MS) return;
    hadBreak = true;
    onBreak();
  }
  function use(): void {
    // The tablet can have slept until this very touch.
    look();
    hadBreak = false;
    lastUse = Date.now();
    writeLastUse(lastUse);
  }

  createEffect(
    () => {
      const state = station.machine?.readings?.state;
      return state !== undefined && isMaking(state);
    },
    (now) => {
      if (now === isRunning) return;
      // Both the start and the end are a use.
      if (now) use();
      isRunning = now;
      if (!now) use();
    },
  );
  let lastWeight: number | undefined;
  createEffect(
    () => station.scale?.readings?.weight,
    (weight) => {
      if (weight === undefined) return;
      if (lastWeight !== undefined && Math.abs(weight - lastWeight) <= TOUCHED) return;
      // The first weight only says what was there already.
      if (lastWeight !== undefined) use();
      lastWeight = weight;
    },
  );

  // Not at once, because a component can't change signals while it's being made.
  onSettled(look);
  const timer = setInterval(look, LOOK_EVERY_MS);
  // Before the tap itself, so that it's about what comes after the break.
  addEventListener("pointerdown", use, { capture: true });
  // So that whoever turns the tablet on sees the new drink, and not the old one changing under their finger.
  document.addEventListener("visibilitychange", look);
  onCleanup(() => {
    clearInterval(timer);
    removeEventListener("pointerdown", use, { capture: true });
    document.removeEventListener("visibilitychange", look);
  });
}

/** Some browsers refuse storage. Then closing Ritual just isn't a break. */
function readLastUse(): number | undefined {
  try {
    return Number(localStorage.getItem(LAST_USE_KEY)) || undefined;
  } catch {
    return undefined;
  }
}
function writeLastUse(at: number): void {
  try {
    localStorage.setItem(LAST_USE_KEY, String(at));
  } catch {
    // As above.
  }
}
