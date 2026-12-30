// Why the machine can't make something yet, worked out from the Station.

import type { Operation } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";

export type Obstacle =
  | { readonly type: "noMachine" }
  | { readonly type: "machineError" }
  | { readonly type: "tankEmpty" }
  /** For this drink, or this mug. */
  | { readonly type: "notEnoughWater"; readonly what: string }
  | { readonly type: "asleep" }
  | { readonly type: "busy" }
  /** After a cleaning that was stopped. */
  | { readonly type: "detergent" }
  | { readonly type: "noScale" }
  /** Decaid is still waiting for the last drops, and would miss the next shot. */
  | { readonly type: "settling" }
  /** In °C. */
  | { readonly type: "heating"; readonly now: number; readonly target: number };

/**
 * The machine says so, or it's as low as **Block at**, which is where it should ask for water. Not while it runs, because the pump
 * moves the level, and with a refill kit only the machine knows.
 */
export function isTankEmpty({ machine }: Station): boolean {
  const type = machine?.readings?.state.type;
  if (type === "needsWater") return true;
  const { water, hasRefillKit } = machine ?? {};
  const isWaiting = type === "ready" || type === "heating";
  return isWaiting && !hasRefillKit && water !== undefined && water.level <= water.refillLevel;
}

/** The first thing that somebody has to do something about, or wait for. `undefined` when it can start. */
export function inTheWayOf(
  what: Operation | "cleaning",
  station: Station,
  hasDetergent = false,
  shortage?: { readonly what: string },
): Obstacle | undefined {
  const readings = station.machine?.readings;
  if (!readings) return { type: "noMachine" };
  const isEspresso = what === "espresso";
  switch (readings.state.type) {
    case "error":
      return { type: "machineError" };
    case "sleeping":
      return { type: "asleep" };
    case "busy":
      return { type: "busy" };
  }
  // A cleaning is never held back by a level, only by the machine itself.
  const isDrink = what !== "cleaning" && what !== "flush";
  if (readings.state.type === "needsWater" || (isDrink && isTankEmpty(station))) return { type: "tankEmpty" };
  if (isEspresso && hasDetergent) return { type: "detergent" };
  if (shortage) return { type: "notEnoughWater", what: shortage.what };
  // Only a shot is stopped by its weight. If somebody switched that off, it's theirs to stop.
  if (isEspresso && !station.scale?.readings && station.safety.isOn !== false) return { type: "noScale" };
  if (isEspresso && station.guard.isLastShotSettling) return { type: "settling" };
  if (readings.state.type === "heating") {
    return { type: "heating", now: readings.groupTemperature, target: readings.targetGroupTemperature };
  }
  return undefined;
}
