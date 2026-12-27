import { createSignal } from "solid-js";
import type { Operation } from "./machine-state.ts";
import type { Readings } from "./machine-messages.ts";

/** Steam, hot water or a flush, from the tap on the group head on. An espresso is a `Shot`, which knows far more. */
export interface Run {
  /** Counted since Ritual was opened, to tell one from another. */
  readonly number: number;
  readonly what: Exclude<Operation, "espresso">;
  /** `ending` is after it was stopped, while the machine still does something, such as purging the wand. */
  readonly phase: "preparing" | "running" | "ending" | "over";
  /** How long it has really been running, without what comes before and after. */
  readonly seconds: number;
  /** In ml, by the machine's own count. */
  readonly volume: number;
  /** In grams, for hot water. `undefined` until the scale is zeroed, which Decaid does at the start, or without a scale. */
  readonly weight: number | undefined;
}

/** Below this, the scale has been zeroed. Decaid takes the same. */
const ZEROED = 3;
/** Between two messages. Longer than this, some are missing, and nobody knows what happened meanwhile. */
const LONGEST_GAP_S = 2;

export interface Runs {
  /** The one that's running, or else the last one. */
  readonly latest: Run | undefined;
}

export function createRuns(weight: () => number | undefined) {
  const [latest, setLatest] = createSignal<Run>();
  // The same as `latest`, but up to date at once.
  let run: Run | undefined;
  let lastAt = 0;
  let isZeroed = false;

  function show(next: Run): void {
    run = next;
    setLatest(next);
  }
  function finish(): void {
    if (run && run.phase !== "over") show({ ...run, phase: "over" });
  }

  return {
    get latest() {
      return latest();
    },
    /** `at` is when the machine measured it, in milliseconds. */
    onReadings({ state, flow }: Readings, at: number): void {
      const since = Math.min(LONGEST_GAP_S, Math.max(0, (at - lastAt) / 1_000));
      lastAt = at;
      if (!("phase" in state) || state.type === "espresso") return finish();
      const isNew = !run || run.phase === "over" || run.what !== state.type;
      if (isNew) {
        finish();
        isZeroed = false;
        const number = (run?.number ?? 0) + 1;
        run = { number, what: state.type, phase: "preparing", seconds: 0, volume: 0, weight: undefined };
      }
      const now = run!;
      const onScale = state.type === "hotWater" ? weight() : undefined;
      if (onScale !== undefined && onScale <= ZEROED) isZeroed = true;
      const isRunning = state.phase === "pouring" || state.phase === "preinfusion";
      const isEnding = state.phase === "ending";
      show({
        ...now,
        phase: isEnding ? "ending" : isRunning || now.seconds > 0 ? "running" : "preparing",
        // The first message that says so is when it starts.
        seconds: now.seconds + (isRunning && now.phase !== "preparing" ? since : 0),
        volume: now.volume + (isRunning && now.phase !== "preparing" ? flow * since : 0),
        weight: isZeroed ? (onScale ?? now.weight) : undefined,
      });
    },
    /** It won't tell how it ended. */
    onGone: finish,
  };
}
