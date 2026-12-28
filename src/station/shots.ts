import { createSignal } from "solid-js";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import { isCupOff } from "./cup.ts";
import type { ShotId } from "./history.ts";
import type { Readings, Recipe } from "./machine-messages.ts";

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
  /** Counted since Ritual was opened, to tell one from another. */
  readonly number: number;
  /** What Decaid saves it as. `undefined` if it isn't following this shot. */
  readonly id: ShotId | undefined;
  /**
   * After the water stops, the last drops still fall. That's `settling`, for as long as Decaid waits for them. It's `unseen` when Decaid
   * lost the machine while it poured: the machine goes on by itself, so nobody knows whether it still does.
   */
  readonly phase: "pouring" | "settling" | "unseen" | "over";
  /** How long the water ran. */
  readonly seconds: number;
  /** What's in the cup, also once that's taken off the scale. `undefined` when the scale hasn't said. */
  readonly weight: number | undefined;
  /** What it was made with. Changing the recipe after the shot doesn't change it. */
  readonly recipe: Recipe | undefined;
  /** What it was meant to weigh. */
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

/** The last drops have fallen after this long, in ms. What comes later isn't this shot's. */
const DRIPS_FOR = 2_000;
/** In grams. While it settles, a weight that falls by more than this from one message to the next is a cup that's taken away. */
const TAKEN = 2;
/** One that rises by more is a hand on the cup. The last drops never fall that fast. */
const PRESSED = 3;
/** In ms. When the machine is back after longer than this, what it makes is another shot. */
export const SAME_SHOT_WITHIN = 90_000;

/** What a shot is made of, besides what the machine measures. */
interface Around {
  readonly weight: () => number | undefined;
  readonly recipe: () => Recipe | undefined;
  /** Cleaning runs as an espresso too, and isn't a shot. */
  readonly isForDrinking: () => boolean;
}

/** Collects each shot as its messages come, so that a chart that isn't on screen misses nothing. */
export function createShots(around: Around) {
  const [latest, setLatest] = createSignal<Shot>();
  const [previous, setPrevious] = createSignal<Shot>();
  // The same as `latest`, but up to date at once.
  let shot: Shot | undefined;
  let startedAt = 0;
  /** When the machine last said that it pours. */
  let pouredAt = 0;
  /** What's in the cup won't change any more. */
  let isWeighed = false;
  let isFollowed = false;
  let followedId: ShotId | undefined;

  /** Only for a shot that isn't over. */
  function show(next: Shot): void {
    shot = { ...next, recipe: withLateChanges(next.recipe) };
    setLatest(shot);
  }
  function finish(): void {
    if (shot && shot.phase !== "over") show({ ...shot, phase: "over" });
  }
  /**
   * Decaid hears of a change a moment after it's made, which can be after the first water. The beans were ground and weighed
   * before that, so it still counts. Decaid makes its own copy when the shot is over, so the two are the same. The machine
   * goes by the yield and the temperature that it had at the start.
   */
  function withLateChanges(recipe: Recipe | undefined): Recipe | undefined {
    const now = around.recipe();
    if (!recipe || !now || (recipe.grind === now.grind && recipe.dose === now.dose)) return recipe;
    return { ...recipe, grind: now.grind, dose: now.dose };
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
      const isPouring =
        around.isForDrinking() &&
        state.type === "espresso" &&
        (state.phase === "preinfusion" || state.phase === "pouring");
      if (isPouring) {
        const onScale = around.weight();
        const isOff = onScale !== undefined && isCupOff(onScale);
        const isBack = shot?.phase === "unseen" && at - pouredAt < SAME_SHOT_WITHIN;
        pouredAt = at;
        if (!shot || (shot.phase !== "pouring" && !isBack)) {
          finish();
          if (shot) setPrevious(shot);
          startedAt = at;
          isWeighed = false;
          // A copy, because the Station changes its own in place.
          const now = around.recipe();
          const recipe = now && { ...now };
          shot = {
            number: (shot?.number ?? 0) + 1,
            id: followedId,
            phase: "pouring",
            seconds: 0,
            weight: onScale,
            recipe,
            targetYield: recipe?.targetYield,
            samples: [],
          };
        }
        const seconds = (at - startedAt) / 1_000;
        const sample = { seconds, pressure, flow, weight: isOff ? undefined : onScale };
        const weight = isOff ? shot.weight : onScale;
        show({ ...shot, phase: "pouring", seconds, weight, samples: [...shot.samples, sample] });
      } else if (shot?.phase === "pouring") {
        // Nobody is waiting for the last drops if Decaid isn't following this shot.
        if (isFollowed) show({ ...shot, phase: "settling" });
        else finish();
      } else if (shot?.phase === "unseen") {
        finish();
      }
    },
    /** `at` is when Decaid heard it from the scale. */
    onWeight(weight: number, at: number): void {
      if (shot?.phase === "unseen" && !isCupOff(weight)) return show({ ...shot, weight });
      if (shot?.phase !== "settling" || isWeighed) return;
      const change = weight - (shot.weight ?? weight);
      // Coffee that falls once the cup is gone ends up in the drip tray, so what was in the cup by then is what counts.
      isWeighed = at - pouredAt > DRIPS_FOR || change < -TAKEN || change > PRESSED;
      if (!isWeighed) show({ ...shot, weight });
    },
    onFollowing(state: ShotStateEventState, shotId?: ShotId): void {
      isFollowed = state !== "idle" && state !== "finished";
      followedId = isFollowed ? shotId : undefined;
      // It can say so a moment after the first water.
      if (followedId && shot?.phase === "pouring" && !shot.id) show({ ...shot, id: followedId });
      if (!isFollowed && shot?.phase === "settling") finish();
    },
    /** Decaid lost it, so it won't tell how the shot ended. */
    onGone(): void {
      isFollowed = false;
      followedId = undefined;
      if (shot?.phase === "pouring") show({ ...shot, phase: "unseen" });
      else if (shot?.phase === "settling") finish();
    },
  };
}
