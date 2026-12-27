// Why the machine can't make something yet, worked out from the Station.

import type { Operation } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";

export type Obstacle =
  | { readonly type: "noMachine" }
  | { readonly type: "machineError" }
  | { readonly type: "tankEmpty" }
  | { readonly type: "asleep" }
  | { readonly type: "busy" }
  /** After a cleaning that was stopped. */
  | { readonly type: "detergent" }
  | { readonly type: "noScale" }
  /** Decaid is still waiting for the last drops, and would miss the next shot. */
  | { readonly type: "settling" }
  /** In °C. */
  | { readonly type: "heating"; readonly now: number; readonly target: number };

/** The first thing that somebody has to do something about, or wait for. `undefined` when it can start. */
export function inTheWayOf(what: Operation | "cleaning", station: Station, hasDetergent = false): Obstacle | undefined {
  const readings = station.machine?.readings;
  if (!readings) return { type: "noMachine" };
  const isEspresso = what === "espresso";
  switch (readings.state.type) {
    case "error":
      return { type: "machineError" };
    case "needsWater":
      return { type: "tankEmpty" };
    case "sleeping":
      return { type: "asleep" };
    case "busy":
      return { type: "busy" };
  }
  if (isEspresso && hasDetergent) return { type: "detergent" };
  // Only a shot is stopped by its weight. If somebody switched that off, it's theirs to stop.
  if (isEspresso && !station.scale?.readings && station.safety.isOn !== false) return { type: "noScale" };
  if (isEspresso && station.guard.isLastShotSettling) return { type: "settling" };
  if (readings.state.type === "heating") {
    return { type: "heating", now: readings.groupTemperature, target: readings.targetGroupTemperature };
  }
  return undefined;
}
