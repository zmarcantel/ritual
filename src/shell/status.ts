// What the top bar says, worked out from the Station. It has no layout in it, so it can be tested by itself.

import { isMaking, type MachineState, type Operation, type Phase } from "../station/machine-state.ts";
import type { Machine } from "../station/machine.ts";
import { isTankEmpty } from "../drink/in-the-way.ts";
import type { Tank } from "../drink/tank.ts";
import type { Station } from "../station/station.ts";

/** In percent. From here down, a scale's battery stands out. */
export const LOW_BATTERY = 20;

/** Why nothing can be made, until somebody does something about it. The first that's true is the one that shows. */
export type Trouble = "noMachine" | "machineError" | "tankEmpty" | "noScale";

/** What needs attention, but can wait. */
export type Concern = "battery" | "heating" | "purge" | "water";

export function troubleOf(station: Station): Trouble | undefined {
  const state = station.machine?.readings?.state;
  if (!state) return "noMachine";
  if (state.type === "error") return "machineError";
  if (isTankEmpty(station)) return "tankEmpty";
  // There's nothing to weigh in a cleaning.
  if (state.type === "espresso" && station.machine?.profile?.isForDrinking === false) return undefined;
  // Nothing can be weighed while the machine sleeps, because Decaid lets go of the scale then.
  if (state.type !== "sleeping" && !station.scale?.readings) return "noScale";
  return undefined;
}

/** Decaid lets go of the scale then, and doesn't take it back until the machine wakes. */
export const isAsleep = (station: Station): boolean => station.machine?.readings?.state.type === "sleeping";
export const ASLEEP = "The machine is sleeping";

export function concernsOf(station: Station, tank?: Pick<Tank, "isLow" | "shortage">): ReadonlySet<Concern> {
  const concerns = new Set<Concern>();
  if (isBatteryLow(station.scale?.readings?.battery)) concerns.add("battery");
  if (station.machine?.readings?.state.type === "heating") concerns.add("heating");
  if (tank?.isLow || tank?.shortage) concerns.add("water");
  if (waitsForStop(station.machine)) concerns.add("purge");
  return concerns;
}

/** The steam ran out of time, and the wand is only purged after a tap on Stop. */
export function waitsForStop(machine: Machine | undefined): boolean {
  const state = machine?.readings?.state;
  return state !== undefined && "phase" in state && state.phase === "waitsForStop";
}
export const TAP_TO_PURGE = "Tap Stop to purge";

/** What has the screen. Steam that waits keeps it, so that nobody goes on without a purge. Once that begins, there's nothing left to do. */
export function runningOn(machine: Machine | undefined): Operation | undefined {
  const state = machine?.readings?.state;
  if (!state) return undefined;
  if (isMaking(state)) return state.type;
  return waitsForStop(machine) ? "steam" : undefined;
}

/** Never for a scale that doesn't say. */
export function isBatteryLow(battery: number | undefined): boolean {
  return battery !== undefined && battery <= LOW_BATTERY;
}

export const TROUBLES: Readonly<Record<Trouble, string>> = {
  noMachine: "Machine unavailable",
  machineError: "The machine has a problem",
  tankEmpty: "Water tank empty",
  noScale: "Scale unavailable",
};

const MAKING: Readonly<Record<Operation, string>> = {
  espresso: "Pouring",
  steam: "Steaming",
  hotWater: "Pouring water",
  flush: "Flushing",
};

/** The first word. It's only "Ready" when the machine can start. */
export function doing(state: MachineState, isCleaning = false): string {
  if (isCleaning && state.type === "espresso") return "Cleaning";
  switch (state.type) {
    case "sleeping":
      return "Asleep";
    case "heating":
      return "Heating";
    case "ready":
      return "Ready";
    case "needsWater":
      return TROUBLES.tankEmpty;
    case "error":
      return TROUBLES.machineError;
    case "busy":
      return "Busy";
    default:
      return making(state.type, state.phase);
  }
}

function making(what: Operation, phase: Phase): string {
  if (phase === "waitsForStop") return TAP_TO_PURGE;
  if (phase === "ending") return what === "steam" ? "Purging" : what === "espresso" ? "Settling" : MAKING[what];
  return MAKING[what];
}
