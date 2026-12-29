// Watches the tank before and after everything that the machine makes, to know what the next one will take.

import { createEffect, createMemo, onCleanup, untrack } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { withMeasured, type Measurable } from "../kitchen/water.ts";
import type { Run } from "../station/runs.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { waterIn } from "./hot-water.ts";
import { PURGE } from "./milk.ts";

/** The level is still once it has moved by no more than `STILL_WITHIN` for this long. Both are guesses, to check on a real machine. */
export const STILL_AFTER_MS = 3_000;
/** In mm. */
const STILL_WITHIN = 0.3;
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
  /** What the level has been close to since it was last seen to move. */
  let anchor: number | undefined;
  let isStill = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** What's running, or has run while the level still moves. `before` is `undefined` if that wasn't known. */
  let step: { readonly before: number | undefined; lowest: number; isFilled: boolean; isOver: boolean } | undefined;
  let made: Made | undefined;

  function waitUntilStill(): void {
    isStill = false;
    anchor = level;
    clearTimeout(timer);
    timer = setTimeout(() => {
      isStill = true;
      if (step?.isOver) learn();
    }, STILL_AFTER_MS);
  }
  function learn(): void {
    const { before, isFilled } = step!;
    step = undefined;
    if (before === undefined || level === undefined || isFilled || !made) return;
    const mm = before - level;
    if (mm <= 0) return;
    const { what, size } = made;
    kitchen.waterUse.change((now) => withMeasured(now, what, mm, size));
  }

  createEffect(
    () => station.machine?.water?.level,
    (now) => {
      level = now;
      if (now === undefined) {
        // Nobody knows what happens meanwhile.
        clearTimeout(timer);
        isStill = false;
        anchor = undefined;
        step = undefined;
        return;
      }
      if (step) {
        if (now - step.lowest > FILLED) step.isFilled = true;
        step.lowest = Math.min(step.lowest, now);
      }
      if (anchor === undefined || Math.abs(now - anchor) > STILL_WITHIN) waitUntilStill();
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
      // The one before can't be told apart from this one, if the level hadn't come to rest.
      const isKnown = isStill && !step;
      step = { before: isKnown ? level : undefined, lowest: level ?? Infinity, isFilled: false, isOver: false };
      made = undefined;
      return;
    }
    if (!before || !step) return;
    made = untrack(() => (before.startsWith("shot") ? ofShot(station.shots.latest) : ofRun(station.runs.latest)));
    step.isOver = true;
    waitUntilStill();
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
