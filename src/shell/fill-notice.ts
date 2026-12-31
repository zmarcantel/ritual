// Says in time that the tank has to be filled: before the machine goes to sleep, and when it wakes. The guide's page on water says why.

import { createEffect, createSignal, untrack } from "solid-js";
import type { Tank } from "../drink/tank.ts";
import type { MachineState } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";
import type { WakeUps } from "./wake-ups.ts";

/** In minutes. With less than twice this until it sleeps, it's halfway. */
const AHEAD = 10;
const MINUTE = 60_000;

/** `beforeSleep` is about the next time it wakes. */
export type FillReason = "beforeSleep" | "afterWake";

export interface FillNotice {
  readonly shown: FillReason | undefined;
  close(): void;
}

const isAtRest = (state: MachineState | undefined) => state?.type === "ready" || state?.type === "heating";

export function createFillNotice(
  station: Station,
  tank: Pick<Tank, "needsFilling">,
  wakeUps: Pick<WakeUps, "next">,
): FillNotice {
  const [shown, setShown] = createSignal<FillReason>();
  const state = () => station.machine?.readings?.state;
  /** Once is enough, until something is made or the machine has slept. */
  let hasSaid = false;
  /** When the machine was going to sleep as the notice came. Filling the tank doesn't change that. */
  let due: number | undefined;

  function sayBeforeSleep(at: number): void {
    if (!isAtRest(state()) || !tank.needsFilling || !wakeUps.next) return;
    due = at;
    if (hasSaid) return;
    hasSaid = true;
    setShown("beforeSleep");
  }
  function putToSleep(): void {
    due = undefined;
    if (isAtRest(state())) void station.machine?.sleep();
  }

  createEffect(
    () => {
      const { sleeps, sleepsAfter = 0 } = station.rest;
      return { at: sleeps?.at, isAfterFilling: sleeps?.isAfterFilling, after: sleepsAfter };
    },
    ({ at, isAfterFilling, after }) => {
      if (at === undefined) {
        due = undefined;
        return;
      }
      const wait = (until: number, act: () => void) => {
        const timer = setTimeout(() => untrack(act), Math.max(0, until - Date.now()));
        return () => clearTimeout(timer);
      };
      // Decaid counts from the start again. Nobody asked for that by filling the tank.
      if (isAfterFilling && due !== undefined) return wait(due, putToSleep);
      due = undefined;
      return wait(at - Math.min(AHEAD, after / 2) * MINUTE, () => sayBeforeSleep(at));
    },
  );

  let was: MachineState["type"] | undefined;
  createEffect(
    () => state()?.type,
    (now) => {
      // It may only be gone for a moment.
      if (now === undefined || now === was) return;
      const before = was;
      was = now;
      if (now === "needsWater") return;
      if (now !== "ready" && now !== "heating") {
        hasSaid = false;
        setShown(undefined);
      } else if (before === "sleeping" && untrack(() => tank.needsFilling)) setShown("afterWake");
    },
  );
  createEffect(
    () => tank.needsFilling,
    (needs) => {
      if (!needs) setShown(undefined);
    },
  );

  return {
    get shown() {
      return shown();
    },
    close() {
      setShown(undefined);
    },
  };
}
