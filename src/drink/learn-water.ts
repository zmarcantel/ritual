// Watches the tank before and after everything that the machine makes, to know what the next one will take.

import { createEffect, createMemo, onCleanup, untrack } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { withMeasured, type Measurable } from "../kitchen/water.ts";
import type { Run } from "../station/runs.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { movesWater } from "./still-level.ts";
import { waterIn } from "./hot-water.ts";
import { PURGE } from "./milk.ts";

/** Once the machine has stopped for this long, the level is read, or when the next one starts. Later is worse: the reading creeps up. */
export const SETTLES_MS = 10_000;
/** In mm. When the level goes up by this much while the machine stands still, somebody fills the tank. */
const FILLED = 5;
/** In ml. Less than this is a drip. */
const DRIP = 5;

/** What was made, and how much of it. `undefined` if it's too little to learn from, or nobody knows how much it was. */
interface Made {
  readonly what: Measurable;
  readonly size: number;
}

interface Step {
  readonly before: number | undefined;
  after: number | undefined;
  /** Since the machine stopped. */
  lowest: number;
  isFilled: boolean;
  isOver: boolean;
  made: Made | undefined;
}

export function learnWater(station: Station, kitchen: Kitchen): void {
  /** The last level while the machine stood still. While it runs, what it reports jumps by several mm. */
  let level: number | undefined;
  /** What's running, or what has just run. `before` is `undefined` if nobody knew the level then. */
  let step: Step | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** The step is over, and the level is now as it was left. */
  function learn(): void {
    clearTimeout(timer);
    const over = step;
    step = undefined;
    const after = over?.after ?? level;
    if (over?.before === undefined || after === undefined || over.isFilled || !over.made) return;
    const mm = over.before - after;
    if (mm <= 0) return;
    const { what, size } = over.made;
    kitchen.waterUse.change((now) => withMeasured(now, what, mm, size));
  }

  const isMoving = createMemo(() => movesWater(station));
  let jumped: number | undefined;
  createEffect(
    () => ({ now: station.machine?.water?.level, moves: isMoving() }),
    ({ now, moves }) => {
      if (now === undefined) {
        // Nobody knows what happens meanwhile.
        clearTimeout(timer);
        level = undefined;
        step = undefined;
        return;
      }
      if (moves) {
        jumped = now;
        return;
      }
      level = now;
      // When the machine stops, the last jump is still there until the next reading.
      if (!step || now === jumped) return;
      if (now - step.lowest >= FILLED) step.isFilled = true;
      step.lowest = Math.min(step.lowest, now);
    },
  );
  // From when the machine stops, and not from when the shot is over: that's only once the last drops have fallen.
  createEffect(isMoving, (moves) => {
    if (moves || !step) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!step) return;
      step.after = level;
      if (step.isOver) learn();
    }, SETTLES_MS);
  });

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
    if (before && step) {
      step.made = untrack(() =>
        before.startsWith("shot") ? ofShot(station.shots.latest) : ofRun(station.runs.latest),
      );
      step.isOver = true;
      if (step.after !== undefined) learn();
    }
    if (!now) return;
    // What the one before left is what this one starts with.
    learn();
    step = { before: level, after: undefined, lowest: Infinity, isFilled: false, isOver: false, made: undefined };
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
