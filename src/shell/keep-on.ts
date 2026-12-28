import { createEffect } from "solid-js";
import type { Station } from "../station/station.ts";
import type { Sleeping } from "./asleep.ts";
import type { WakeUps } from "./wake-ups.ts";

/**
 * Keeps the tablet's screen on while the machine sleeps, if something has to wake it: if the tablet slept, Decaid would too.
 * That's also so with the screensaver off, and while somebody uses Ritual. When the machine is awake, Decaid sees to it itself.
 */
export function keepScreenOn(station: Station, sleeping: Sleeping, wakeUps: Pick<WakeUps, "next">): void {
  createEffect(
    () => {
      // Asked again after a lost connection, because Decaid forgets it when it restarts.
      if (station.connection.type !== "ready" || !wakeUps.next) return false;
      return sleeping.screen !== "awake" || station.machine?.readings?.state.type === "sleeping";
    },
    (is) => station.display.keepOn(is),
  );
}
