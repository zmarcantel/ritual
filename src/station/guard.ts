import { createSignal } from "solid-js";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import type { Readings } from "./machine-messages.ts";
import { isMaking } from "./machine-state.ts";

/** Why Ritual stopped a shot. */
export type StopReason =
  /** Decaid was still busy with the shot before, so it missed the start of this one, and wouldn't stop it at its weight. */
  | "lastShotSettling"
  /** There was no scale when it started. */
  | "noScale"
  /** The scale was lost while it poured. */
  | "scaleLost";

/** What Ritual itself watches during a shot, so that none runs that nothing will stop. */
export interface Guard {
  /** Why it stopped the latest shot. `undefined` if it didn't. */
  readonly stopped: StopReason | undefined;
  /** The scale was silent for a moment during the latest shot. Its battery may be weak, or its connection bad. */
  readonly isScaleFlaky: boolean;
  /** Decaid is still waiting for the last drops, and would miss a shot that starts now. */
  readonly isLastShotSettling: boolean;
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
/** Coffee that's on its way when the machine stops still ends up in the cup. Decaid stops this many seconds early, too. */
const LOOKS_AHEAD_SECONDS = 1;

/** In grams. */
const NEARLY_NOTHING = 2;

interface Around {
  /** Whether it may stop a shot. It always watches. */
  readonly isOn: () => boolean;
  /** Cleaning runs as an espresso, and has nothing to weigh. */
  readonly isForDrinking: () => boolean;
  readonly targetYield: () => number | undefined;
  readonly hasScale: () => boolean;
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
  /** The scale has been near 0. Until then, it may still show the weight of the cup, which isn't coffee. */
  isTared: boolean;
  /** Decaid stopped looking at the weight. That's for the rest of the shot, also when the scale is back. */
  isAlone: boolean;
  stoppedAt: number | undefined;
}

export type GuardWatch = ReturnType<typeof createGuard>;

export function createGuard(around: Around) {
  const [stopped, setStopped] = createSignal<StopReason>();
  const [isScaleFlaky, setIsScaleFlaky] = createSignal(false);
  const [isLastShotSettling, setIsLastShotSettling] = createSignal(false);
  let following: ShotStateEventState = "idle";
  let shot: Watched | undefined;
  let hasSeenRest = false;

  function stop(at: number, reason?: StopReason): void {
    if (!shot || !around.isOn()) return;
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

  function watchWeight(now: Watched, at: number): void {
    const last = now.weighings[now.weighings.length - 1];
    now.heardAt ??= at;
    const silence = at - Math.max(now.heardAt, last?.at ?? 0);
    if (silence > FLAKY_AFTER_MS) setIsScaleFlaky(true);
    if (silence >= LOST_AFTER_MS) return stop(at, "scaleLost");
    const target = around.targetYield();
    if (!last || !now.isTared || target === undefined) return;
    // While Decaid watches too, it's the one to stop at the weight, and this is only for when it doesn't.
    const isAlone = now.isAlone || silence > FLAKY_AFTER_MS / 2;
    const ahead = isAlone ? silence / 1_000 + LOOKS_AHEAD_SECONDS : 0;
    if (last.weight + flowOf(now.weighings) * ahead >= target) stop(at);
  }

  return {
    get stopped() {
      return stopped();
    },
    get isScaleFlaky() {
      return isScaleFlaky();
    },
    get isLastShotSettling() {
      return isLastShotSettling();
    },
    onReadings({ state }: Readings, at: number): void {
      if (state.type !== "espresso" || !isMaking(state) || !around.isForDrinking()) {
        shot = undefined;
        hasSeenRest = true;
        return;
      }
      if (!shot) {
        setStopped(undefined);
        setIsScaleFlaky(false);
        shot = {
          readings: 0,
          startedAt: at,
          isFollowed: false,
          wasRunning: !hasSeenRest,
          heardAt: undefined,
          weighings: [],
          isTared: false,
          isAlone: false,
          stoppedAt: undefined,
        };
      }
      shot.readings++;
      if (shot.stoppedAt !== undefined) return stop(at);
      const hasWater = state.phase !== "preparing";
      shot.isFollowed ||= following === "preheating" || following === "pouring";
      const reason = badStart(shot, at, hasWater);
      if (reason) return stop(at, reason);
      if (hasWater) watchWeight(shot, at);
    },
    onFollowing(state: ShotStateEventState): void {
      following = state;
      setIsLastShotSettling(state === "stopping");
    },
    onWeight(weight: number, at: number): void {
      if (!shot) return;
      if (Math.abs(weight) < NEARLY_NOTHING) shot.isTared = true;
      shot.weighings = [...shot.weighings.filter((each) => at - each.at <= FLOW_OVER_MS), { weight, at }];
    },
    /** Decaid lost the connection to it. */
    onScaleGone(): void {
      if (shot) shot.isAlone = true;
    },
    onGone(): void {
      shot = undefined;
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
