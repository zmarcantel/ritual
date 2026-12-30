import { createSignal } from "solid-js";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import { isCupOff } from "./cup.ts";
import type { Readings } from "./machine-messages.ts";
import { SAME_SHOT_WITHIN } from "./shots.ts";
import { isMaking } from "./machine-state.ts";

/** Why Ritual stopped a shot. */
export type StopReason =
  /** Somebody most likely tapped Espresso by mistake, as `stopsMistakes` was told. */
  | "mistake"
  /** Decaid was still busy with the shot before, so it missed the start of this one, and wouldn't stop it at its weight. */
  | "lastShotSettling"
  /** There was no scale when it started. */
  | "noScale"
  /** The scale was lost while it poured. */
  | "scaleLost"
  /** Nothing landed on the scale, so the rest would have ended up in the drip tray. */
  | "nothingLanded"
  /** The coffee didn't reach the scale, so it went by the water, and stopped at about its yield. */
  | "byWater";

/** Where the cup is, as far as the scale can tell. */
export type Cup =
  | "onScale"
  /** All that water has gone in, and nothing has landed on the scale. */
  | "missing"
  /** It was there, and somebody took it off. */
  | "lifted";

/**
 * What to do with a shot when nothing lands on the scale. Most often there's no cup, and then every second makes more of a mess. But the
 * cup may stand beside the scale, and then it's a good shot until about its yield, which only the water can tell.
 */
export const NOTHING_LANDS = ["stop", "goByWater"] as const;
export type NothingLands = (typeof NOTHING_LANDS)[number];

/** What Ritual itself watches during a shot, so that none runs that nothing will stop. */
export interface Guard {
  /** Why it stopped the latest shot. `undefined` if it didn't. */
  readonly stopped: StopReason | undefined;
  /** The scale was silent for a moment during the latest shot. Its battery may be weak, or its connection bad. */
  readonly isScaleFlaky: boolean;
  /** During the latest shot. After it, it's how that ended. */
  readonly cup: Cup;
  /** Decaid is still waiting for the last drops, and would miss a shot that starts now. */
  readonly isLastShotSettling: boolean;
  /** Until somebody says so, a shot is stopped. */
  whenNothingLands(way: NothingLands): void;
  /** Asked once for each shot, at its start, whether it's a mistake. Then it's stopped, and it isn't one of the `Shots`. */
  stopsMistakes(isMistake: () => boolean): void;
}

/** From here on, a scale that's silent during a shot is worth a warning. */
export const FLAKY_AFTER_MS = 1_000;
/** From here on, it's lost, and the shot is stopped. Decaid gives up on the weight after as long. */
export const LOST_AFTER_MS = 2_000;
/** Decaid has this long to say that it follows a new shot, or until the first water if that's sooner. */
export const FOLLOWED_WITHIN_MS = 1_000;
/** If the machine goes on after it was told to stop, it's told again this often. */
const STOP_AGAIN_AFTER_MS = 1_000;
/** The flow to estimate with is the average over this long. A longer one is worse, because the flow changes. */
const FLOW_OVER_MS = 1_000;

/** In grams. */
const NEARLY_NOTHING = 2;
/**
 * With this much water in, in ml for each gram of ground coffee, there's coffee on the scale, or it lands somewhere else. It goes by the
 * dose, because the coffee has to take in its water first. In 197 shots on a DE1, the first 2g were there after 2.4 as a rule, and
 * 3.1 at the latest.
 */
const LANDS_WITHIN = 3.3;
/** What stays in the machine and the puck, in ml for each gram of ground coffee. That's the median of the same shots. */
const STAYS_BEHIND = 2.2;
/** In grams, for when nobody said what the dose is. */
const USUAL_DOSE = 18;
/** In ms. Readings come several times a second. If there were none for longer, nobody knows how the water flowed. */
const LONGEST_GAP = 1_000;

interface Around {
  /** Whether it may stop a shot that has no scale to stop it. While there is one, it always may. */
  readonly isOn: () => boolean;
  /** Cleaning runs as an espresso, and has nothing to weigh. */
  readonly isForDrinking: () => boolean;
  readonly dose: () => number | undefined;
  readonly targetYield: () => number | undefined;
  readonly hasScale: () => boolean;
  /** How many seconds of flow before the target Decaid stops, for the coffee that's on its way. */
  readonly shotAhead: () => number;
  readonly stop: () => void;
}

interface Weighing {
  readonly weight: number;
  readonly at: number;
}

/** A shot that's being watched. All times are in milliseconds, and when Decaid measured something, not when we heard of it. */
interface Watched {
  /** How many readings of it there have been. */
  readings: number;
  readonly startedAt: number;
  /** Decaid said that it follows this one. */
  isFollowed: boolean;
  /** It was running already when we started to listen, so how it started is unknown. */
  readonly wasRunning: boolean;
  /** From when on a silent scale counts: the first water, or when it last said something. */
  heardAt: number | undefined;
  weighings: Weighing[];
  /** When the scale last said something, also if that was about a cup that's off. */
  weighedAt: number;
  /** When the machine last said something, while there was water. */
  readAt: number | undefined;
  /** How much water has gone in, in ml. */
  water: number;
  /** How much that was when the cup was taken off. `undefined` while it's there. */
  waterAtLift: number | undefined;
  /** The scale has been near 0. Until then, it may still show the weight of the cup, which isn't coffee. */
  isTared: boolean;
  /** Decaid stopped looking at the weight. That's for the rest of the shot, also when the scale is back. */
  isAlone: boolean;
  stoppedAt: number | undefined;
  readonly isMistake: boolean;
}

/** Without a scale, or without Decaid to zero it, there's no weight to go by. Somebody can switch these off, to brew without one. */
const HAS_NO_WEIGHT: readonly (StopReason | undefined)[] = ["lastShotSettling", "noScale", "scaleLost"];

export type GuardWatch = ReturnType<typeof createGuard>;

export function createGuard(around: Around) {
  const [stopped, setStopped] = createSignal<StopReason>();
  const [isScaleFlaky, setIsScaleFlaky] = createSignal(false);
  const [cup, setCup] = createSignal<Cup>("onScale");
  const [isLastShotSettling, setIsLastShotSettling] = createSignal(false);
  let following: ShotStateEventState = "idle";
  let shot: Watched | undefined;
  let hasSeenRest = false;
  let nothingLands: NothingLands = "stop";
  let isMistake = () => false;

  function stop(at: number, reason?: StopReason): void {
    if (!shot || (HAS_NO_WEIGHT.includes(reason) && !around.isOn())) return;
    if (shot.stoppedAt !== undefined && at - shot.stoppedAt < STOP_AGAIN_AFTER_MS) return;
    if (shot.stoppedAt === undefined && reason) setStopped(reason);
    shot.stoppedAt = at;
    around.stop();
  }

  /** Whether it started in a way that nothing will stop it. */
  function badStart(now: Watched, at: number, hasWater: boolean): StopReason | undefined {
    // Each kind of message has a connection of its own, so the first reading can be here before what Decaid says about it.
    if (now.wasRunning || now.readings < 2) return undefined;
    if (now.readings === 2 && !around.hasScale()) return "noScale";
    if (now.isFollowed) return undefined;
    // It misses a shot that starts at the very end of the last one, too, and then it only says that it's idle.
    const isLate = hasWater || at - now.startedAt >= FOLLOWED_WITHIN_MS;
    return following === "stopping" || isLate ? "lastShotSettling" : undefined;
  }

  function countWater(now: Watched, at: number, flow: number): void {
    const since = Math.min(at - (now.readAt ?? at), LONGEST_GAP);
    now.water += (flow * since) / 1_000;
    now.readAt = at;
  }

  /** What must be in the cup, or beside it, when the scale can't tell. `undefined` when it can. */
  function byWater(now: Watched): number | undefined {
    const weight = now.weighings[now.weighings.length - 1]?.weight ?? 0;
    if (now.waterAtLift !== undefined) return weight + now.water - now.waterAtLift;
    const dose = around.dose() ?? USUAL_DOSE;
    const isMissing = now.isTared && weight < NEARLY_NOTHING && now.water >= dose * LANDS_WITHIN;
    setCup(isMissing ? "missing" : "onScale");
    return isMissing ? now.water - dose * STAYS_BEHIND : undefined;
  }

  function watchWeight(now: Watched, at: number, flow: number): void {
    const last = now.weighings[now.weighings.length - 1];
    now.heardAt ??= at;
    const silence = at - Math.max(now.heardAt, now.weighedAt);
    if (silence > FLAKY_AFTER_MS) setIsScaleFlaky(true);
    if (silence >= LOST_AFTER_MS) return stop(at, "scaleLost");
    const target = around.targetYield();
    const guess = byWater(now);
    if (guess !== undefined) {
      // A cup that was lifted may be back in a moment, and what's in it is worth finishing.
      if (now.waterAtLift === undefined && nothingLands === "stop") return stop(at, "nothingLanded");
      if (target !== undefined && guess + flow * around.shotAhead() >= target) stop(at, "byWater");
      return;
    }
    if (!last || !now.isTared || target === undefined) return;
    // While Decaid watches too, it's the one to stop at the weight, and this is only for when it doesn't.
    const isAlone = now.isAlone || silence > FLAKY_AFTER_MS / 2;
    const ahead = isAlone ? silence / 1_000 + around.shotAhead() : 0;
    // Coffee can't come out faster than water goes in. When Decaid was busy for a moment, the weight catches up all at once, which
    // looks like far more.
    const landing = Math.min(flowOf(now.weighings), flow);
    if (last.weight + landing * ahead >= target) stop(at);
  }

  return {
    get stopped() {
      return stopped();
    },
    get isScaleFlaky() {
      return isScaleFlaky();
    },
    get cup() {
      return cup();
    },
    get isLastShotSettling() {
      return isLastShotSettling();
    },
    whenNothingLands(way: NothingLands): void {
      nothingLands = way;
    },
    stopsMistakes(asks: () => boolean): void {
      isMistake = asks;
    },
    /** The shot that runs was a mistake. Up to date at once. */
    get isStoppingMistake(): boolean {
      return shot?.isMistake === true;
    },
    onReadings({ state, flow }: Readings, at: number): void {
      if (state.type !== "espresso" || !isMaking(state) || !around.isForDrinking()) {
        shot = undefined;
        hasSeenRest = true;
        return;
      }
      if (!shot || at - (shot.readAt ?? at) > SAME_SHOT_WITHIN) {
        setStopped(undefined);
        setIsScaleFlaky(false);
        setCup("onScale");
        shot = {
          readings: 0,
          startedAt: at,
          isFollowed: false,
          wasRunning: !hasSeenRest,
          heardAt: undefined,
          weighings: [],
          weighedAt: 0,
          readAt: undefined,
          water: 0,
          waterAtLift: undefined,
          isTared: false,
          isAlone: false,
          stoppedAt: undefined,
          // One that ran already when Ritual was opened may be nearly done.
          isMistake: hasSeenRest && isMistake(),
        };
        // Without waiting for another reading, because a fresh puck has to stay dry.
        if (shot.isMistake) stop(at, "mistake");
      }
      shot.readings++;
      const hasWater = state.phase !== "preparing";
      if (hasWater) countWater(shot, at, flow);
      if (shot.stoppedAt !== undefined) return stop(at);
      shot.isFollowed ||= following === "preheating" || following === "pouring";
      const reason = badStart(shot, at, hasWater);
      if (reason) return stop(at, reason);
      if (hasWater) watchWeight(shot, at, flow);
    },
    onFollowing(state: ShotStateEventState): void {
      following = state;
      setIsLastShotSettling(state === "stopping");
    },
    onWeight(weight: number, at: number): void {
      if (!shot) return;
      shot.weighedAt = at;
      if (shot.isTared && shot.readAt !== undefined && isCupOff(weight)) {
        shot.waterAtLift ??= shot.water;
        setCup("lifted");
        return;
      }
      shot.waterAtLift = undefined;
      if (Math.abs(weight) < NEARLY_NOTHING) shot.isTared = true;
      shot.weighings = [...shot.weighings.filter((each) => at - each.at <= FLOW_OVER_MS), { weight, at }];
    },
    /** Decaid lost the connection to it. */
    onScaleGone(): void {
      if (shot) shot.isAlone = true;
    },
    onGone(): void {
      // The machine doesn't need Decaid to go on. If it's back in time, Decaid doesn't follow this shot any more, so it's up to Ritual.
      if (shot) shot.isAlone = true;
      hasSeenRest = false;
      following = "idle";
      setIsLastShotSettling(false);
    },
  };
}

/** In g/s. */
function flowOf(weighings: readonly Weighing[]): number {
  const first = weighings[0];
  const last = weighings[weighings.length - 1];
  if (!first || !last || last.at === first.at) return 0;
  return Math.max(0, (last.weight - first.weight) / ((last.at - first.at) / 1_000));
}
