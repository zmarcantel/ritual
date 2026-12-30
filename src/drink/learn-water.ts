// Watches the tank before and after everything that the machine makes, to know what the next one will take.

import { createEffect, createMemo, onCleanup, untrack } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { withMeasured, type Measurable } from "../kitchen/water.ts";
import type { Run } from "../station/runs.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { waterIn } from "./hot-water.ts";
import { PURGE } from "./milk.ts";

/** After it has ended, the level is read once this has passed, or when the next one starts. A guess, to check on a real machine. */
export const SETTLES_MS = 10_000;
/** In mm. When the level goes up by more than this meanwhile, somebody fills the tank. */
const FILLED = 1;
/** In ml. Less than this is a drip. */
const DRIP = 5;

/** What was made, and how much of it. `undefined` if it's too little to learn from, or nobody knows how much it was. */
interface Made {
  readonly what: Measurable;
  readonly size: number;
}

export function learnWater(station: Station, kitchen: Kitchen): void {
  let level: number | undefined;
  /** What's running, or what has just run. `before` is `undefined` if nobody knew the level then. */
  let step:
    { readonly before: number | undefined; lowest: number; isFilled: boolean; made?: Made | undefined } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** The level is now as it was left. */
  function learn(): void {
    clearTimeout(timer);
    const over = step;
    step = undefined;
    if (over?.before === undefined || level === undefined || over.isFilled || !over.made) return;
    const mm = over.before - level;
    if (mm <= 0) return;
    const { what, size } = over.made;
    kitchen.waterUse.change((now) => withMeasured(now, what, mm, size));
  }

  createEffect(
    () => station.machine?.water?.level,
    (now) => {
      level = now;
      if (now === undefined) {
        // Nobody knows what happens meanwhile.
        clearTimeout(timer);
        step = undefined;
        return;
      }
      if (!step) return;
      if (now - step.lowest > FILLED) step.isFilled = true;
      step.lowest = Math.min(step.lowest, now);
    },
  );

  let ran: string | undefined;
  /** Whatever the machine makes, until it's over. */
  const running = () => {
    const shot = station.shots.latest;
    if (shot && shot.phase !== "over") return `shot ${shot.number}`;
    const run = station.runs.latest;
    return run && run.phase !== "over" ? `run ${run.number}` : undefined;
  };
  // A memo, or every reading would count as a new start.
  createEffect(createMemo(running), (now) => {
    const before = ran;
    ran = now;
    if (now) {
      // What the one before left is what this one starts with.
      learn();
      step = { before: level, lowest: level ?? Infinity, isFilled: false };
      return;
    }
    if (!before || !step) return;
    step.made = untrack(() => (before.startsWith("shot") ? ofShot(station.shots.latest) : ofRun(station.runs.latest)));
    timer = setTimeout(learn, SETTLES_MS);
  });
  onCleanup(() => clearTimeout(timer));

  function ofShot(shot: Shot | undefined): Made | undefined {
    const dose = shot?.recipe?.dose;
    const inCup = shot?.weight ?? shot?.targetYield;
    return dose && inCup && inCup > 0 ? { what: "espresso", size: dose + inCup } : undefined;
  }
  function ofRun(run: Run | undefined): Made | undefined {
    if (!run || run.seconds <= 0) return undefined;
    const { machine } = station;
    switch (run.what) {
      case "steam": {
        const flow = machine?.settings?.steam.flow;
        return flow && run.seconds > PURGE ? { what: "steam", size: run.seconds * flow } : undefined;
      }
      case "hotWater": {
        const ml = waterIn(run, station.scale !== undefined);
        return ml > DRIP ? { what: "hotWater", size: ml } : undefined;
      }
      case "flush":
        return { what: "flush", size: 1 };
      case "cleaning": {
        const title = machine?.profile?.title;
        return title ? { what: { cleaning: title }, size: 1 } : undefined;
      }
    }
  }
}
