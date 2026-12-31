// Finds out where the level usually is after a refill. The guide's page on water has a recording of one.

import { createEffect, onCleanup } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { withMeasured } from "../kitchen/water.ts";
import type { Station } from "../station/station.ts";
import { createStillLevel } from "./still-level.ts";

/** A level counts once it has stayed where it is for this long. */
export const STAYS_MS = 60_000;
/** In mm. Closer than this to where it was, it stays. */
const SAME = 1;
/** In mm. It's a refill from here up. The level alone drifts by about 2 overnight. */
const FILLED = 5;
/** In mm. Below this, the tank isn't in the machine. Put back as it was, it isn't a refill. */
const IS_OUT = 1;

export function learnRefill(station: Station, kitchen: Kitchen): void {
  const level = createStillLevel(station);
  /** The last one that stayed. */
  let before: number | undefined;
  /** Where it seems to stay now, until it's clear. */
  let around: number | undefined;
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(level, (now) => {
    if (now === undefined || now < IS_OUT) {
      clearTimeout(timer);
      around = undefined;
      return;
    }
    latest = now;
    if (around !== undefined && Math.abs(now - around) < SAME) return;
    around = now;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (before !== undefined && latest - before >= FILLED) {
        kitchen.waterUse.change((use) => withMeasured(use, "refill", latest, 1));
      }
      before = latest;
    }, STAYS_MS);
  });
  onCleanup(() => clearTimeout(timer));
}
