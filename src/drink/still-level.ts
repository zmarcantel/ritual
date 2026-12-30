// The level in the tank, without the jumps while the machine runs. The guide's page on water has a recording of them.

import { createEffect, createMemo, createSignal, onCleanup, type Accessor } from "solid-js";
import type { Station } from "../station/station.ts";

/** After the machine has stopped, the level swings for this long. */
export const SWINGS_MS = 5_000;

/** Whether the machine runs, until it's back at rest. What comes after the pouring moves the level as much. */
export function movesWater(station: Station): boolean {
  const state = station.machine?.readings?.state;
  return state !== undefined && ("phase" in state || state.type === "busy");
}

/** While the machine runs, and just after, it's the level from before. */
export function createStillLevel(station: Station): Accessor<number | undefined> {
  const isMoving = createMemo(() => movesWater(station));
  const [swings, setSwings] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(isMoving, (moves) => {
    clearTimeout(timer);
    if (moves) setSwings(true);
    else timer = setTimeout(() => setSwings(false), SWINGS_MS);
  });
  onCleanup(() => clearTimeout(timer));
  return createMemo<number | undefined>((before) => {
    const now = station.machine?.water?.level;
    return now !== undefined && before !== undefined && (isMoving() || swings()) ? before : now;
  });
}
