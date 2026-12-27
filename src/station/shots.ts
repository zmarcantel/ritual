import { createSignal } from "solid-js";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import type { Readings } from "./machine-messages.ts";

/** One moment of a shot. */
export interface ShotSample {
  /** Since the first water. */
  readonly seconds: number;
  readonly pressure: number;
  readonly flow: number;
  /** `undefined` when there was no scale, or it had gone quiet. */
  readonly weight: number | undefined;
}

/** A shot, from its first water on. */
export interface Shot {
  /** After the water stops, the last drops still fall. That's `settling`, for as long as Decaid waits for them. */
  readonly phase: "pouring" | "settling" | "over";
  /** How long the water ran. */
  readonly seconds: number;
  /** What's in the cup, also while it settles. `undefined` when the scale hasn't said. */
  readonly weight: number | undefined;
  /** What it was meant to weigh when it started. */
  readonly targetYield: number | undefined;
  /** While the water ran. */
  readonly samples: readonly ShotSample[];
}

/** The shots since Ritual was opened. */
export interface Shots {
  /** The one that's running, or else the last one. */
  readonly latest: Shot | undefined;
  /** The one before that. */
  readonly previous: Shot | undefined;
}

/** What a shot is made of, besides what the machine measures. */
interface Around {
  readonly weight: () => number | undefined;
  readonly targetYield: () => number | undefined;
}

export type ShotRecorder = ReturnType<typeof createShots>;

/** Collects each shot as its messages come, so that a chart that isn't on screen misses nothing. */
export function createShots(around: Around) {
  const [latest, setLatest] = createSignal<Shot>();
  const [previous, setPrevious] = createSignal<Shot>();
  // The same as `latest`, but up to date at once.
  let shot: Shot | undefined;
  let startedAt = 0;
  let isFollowed = false;

  function show(next: Shot): void {
    shot = next;
    setLatest(next);
  }
  function finish(): void {
    if (shot && shot.phase !== "over") show({ ...shot, phase: "over", weight: around.weight() ?? shot.weight });
  }

  return {
    get latest() {
      return latest();
    },
    get previous() {
      return previous();
    },
    /** `at` is when the machine measured it, in milliseconds. A message can come late, so the time that it comes doesn't count. */
    onReadings({ state, pressure, flow }: Readings, at: number): void {
      const isPouring = state.type === "espresso" && (state.phase === "preinfusion" || state.phase === "pouring");
      const weight = around.weight();
      if (isPouring) {
        if (shot?.phase !== "pouring") {
          finish();
          if (shot) setPrevious(shot);
          startedAt = at;
          shot = { phase: "pouring", seconds: 0, weight, targetYield: around.targetYield(), samples: [] };
        }
        const seconds = (at - startedAt) / 1_000;
        show({ ...shot, seconds, weight, samples: [...shot.samples, { seconds, pressure, flow, weight }] });
      } else if (shot?.phase === "pouring") {
        // Nobody is waiting for the last drops if Decaid isn't following this shot.
        if (isFollowed) show({ ...shot, phase: "settling", weight: weight ?? shot.weight });
        else finish();
      } else if (shot?.phase === "settling") {
        show({ ...shot, weight: weight ?? shot.weight });
      }
    },
    /** What Decaid says about the shot that it's following. */
    onFollowing(state: ShotStateEventState): void {
      isFollowed = state !== "idle" && state !== "finished";
      if (!isFollowed && shot?.phase === "settling") finish();
    },
    /** The machine is gone, and won't tell how it ended. */
    onGone(): void {
      isFollowed = false;
      finish();
    },
  };
}
