import { createEffect, createMemo } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { isNight, nightOf } from "../kitchen/screensaver.ts";
import type { Station } from "../station/station.ts";
import type { Sleeping } from "./asleep.ts";
import { createMinutes } from "./clock.ts";

/**
 * Dims the tablet while the machine sleeps and nobody touches it, with or without a screensaver, and sets it back afterward. What it was is kept, and set each time that Ritual
 * opens, because it may have been closed while the screen was dim. Decaid only undoes that by itself from 0.
 */
export function createBrightness(
  station: Station,
  { screensaver, brightness }: Pick<Kitchen, "screensaver" | "brightness">,
  sleeping: Sleeping,
): void {
  const now = createMinutes();
  const dimmedTo = createMemo(() => {
    if (sleeping.screen !== "asleep") return undefined;
    return isNight(now(), nightOf(station.options.now))
      ? screensaver.now.brightnessAtNight
      : screensaver.now.brightnessByDay;
  });
  const usual = createMemo(() => brightness.now.usual);
  /** Also again after a lost connection, because Decaid forgets it when it restarts. */
  const canTell = createMemo(() => station.connection.type === "ready" && station.store.all !== undefined);
  let isDimmed = false;

  async function dim(to: number): Promise<void> {
    const wasDimmed = isDimmed;
    isDimmed = true;
    if (!wasDimmed) {
      const before = await station.display.brightness();
      // Nobody wants 0 while they're using it.
      if (before) brightness.change(() => ({ usual: before }));
      // Somebody touched it in the meantime.
      if (!isDimmed) return;
    }
    await station.display.setBrightness(to);
  }

  createEffect(
    () => (canTell() ? { to: dimmedTo(), usual: usual() } : undefined),
    (wanted) => {
      if (!wanted) return;
      if (wanted.to !== undefined) return void dim(wanted.to);
      isDimmed = false;
      void station.display.setBrightness(wanted.usual);
    },
  );
}
