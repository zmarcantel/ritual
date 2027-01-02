import { createEffect, createMemo } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { screenFor } from "../kitchen/ring-light.ts";
import { isNight, nightOf } from "../kitchen/screensaver.ts";
import type { Station } from "../station/station.ts";
import type { Sleeping } from "./asleep.ts";
import { createMinutes } from "./clock.ts";
import { isRingLit } from "../camera/ring-light.ts";

/**
 * Dims the tablet while the machine sleeps and nobody touches it, with or without a screensaver, makes it a lamp for a photo, and sets it back afterward. What it was is kept, and set each time that Ritual
 * opens, because it may have been closed in the meantime. Decaid only undoes that by itself from 0.
 */
export function createBrightness(
  station: Station,
  { screensaver, brightness, ringLight }: Pick<Kitchen, "screensaver" | "brightness" | "ringLight">,
  sleeping: Sleeping,
): void {
  const now = createMinutes();
  const changedTo = createMemo(() => {
    if (sleeping.screen !== "asleep") return isRingLit() ? screenFor(ringLight.now) : undefined;
    return isNight(now(), nightOf(station.options.now))
      ? screensaver.now.brightnessAtNight
      : screensaver.now.brightnessByDay;
  });
  const usual = createMemo(() => brightness.now.usual);
  /** Also again after a lost connection, because Decaid forgets it when it restarts. */
  const canTell = createMemo(() => station.connection.type === "ready" && station.store.all !== undefined);
  let isChanged = false;
  /** The newest that's wanted, because it can change again while Decaid is asked. */
  let wantedNow = 0;

  async function change(to: number): Promise<void> {
    wantedNow = to;
    const wasChanged = isChanged;
    isChanged = true;
    if (!wasChanged) {
      const before = await station.display.brightness();
      // Nobody wants 0 while they're using it.
      if (before) brightness.change(() => ({ usual: before }));
      // Somebody touched it in the meantime.
      if (!isChanged) return;
    }
    await station.display.setBrightness(wantedNow);
  }

  createEffect(
    () => (canTell() ? { to: changedTo(), usual: usual() } : undefined),
    (wanted) => {
      if (!wanted) return;
      if (wanted.to !== undefined) return void change(wanted.to);
      isChanged = false;
      void station.display.setBrightness(wanted.usual);
    },
  );
}
