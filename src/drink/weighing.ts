// What's on the scale while milk is weighed, worked out from its readings alone. The guide's page on how it behaves has the rules.

/** Something at least this heavy is a pitcher, in g. */
const PITCHER = 20;
/** At least this much is milk that somebody poured. Less could be a drip, or a spoon. */
const MILK = 30;
/** Between two readings of the same thing, in g. */
const STILL = 1;
/** As near as this, it's the same pitcher. A few drops of milk may be left in it. */
const SAME = 8;
/** Another amount, and not only a scale that isn't sure. */
const ANOTHER = 2;
/** A pour that has begun, and not a hand on the pitcher. */
const RISES = 3;

/** How long something has to stay the same before it counts, in ms. */
const LANDED_MS = 500;
const POURED_MS = 1_000;
/** Long enough to go by, if the pitcher is lifted before `POURED_MS`. */
const BRIEFLY_MS = 300;
const CHANGED_MS = 600;
const LIFTED_MS = 1_000;

/** Every weight is as the scale says it, except for `pitcher` and `grams`, which are what those really weigh. */
export type Weighing =
  /** Nothing yet. `ignores` is what was on the scale before, such as the finished shot. */
  | {
      readonly type: "waiting";
      /** What the scale says when it's empty. */
      readonly empty: number;
      readonly ignores?: number | undefined;
      /** A pitcher that was here, and either was lifted or was zeroed on the scale itself. Nobody can tell which yet. */
      readonly seen?: number | undefined;
    }
  /** Something heavy, and most likely the empty pitcher. `at` is what the scale said. */
  | { readonly type: "pitcher"; readonly empty: number; readonly at: number; readonly pitcher: number }
  /** The scale was asked to zero. */
  | { readonly type: "zeroing"; readonly pitcher: number; readonly from: number }
  /** `zero` is what the scale says with only the pitcher on it. */
  | {
      readonly type: "pouring";
      readonly zero: number;
      readonly pitcher: number;
      /** The milk that it last said for a moment, in g. */
      readonly briefly?: number | undefined;
    }
  | { readonly type: "weighed"; readonly zero: number; readonly pitcher: number; readonly grams: number }
  /** The pitcher is under the steam wand. */
  | { readonly type: "lifted"; readonly empty: number; readonly pitcher: number; readonly grams: number };

/** A reading, and how long it has been the same. */
export interface Steady {
  readonly weight: number;
  readonly forMs: number;
}

/** Remembers how long the scale has said the same. */
export function createSteady(): (weight: number, at: number) => Steady {
  let held: { weight: number; since: number } | undefined;
  return (weight, at) => {
    if (!held || Math.abs(weight - held.weight) > STILL) held = { weight, since: at };
    return { weight, forMs: at - held.since };
  };
}

export const WAITING: Weighing = { type: "waiting", empty: 0 };

/** What it is now, given what it was. The same object if nothing changed. */
export function weigh(before: Weighing, { weight, forMs }: Steady): Weighing {
  switch (before.type) {
    case "waiting":
      return waiting(before, weight, forMs);
    case "pitcher": {
      if (weight - before.at > RISES) return { type: "pouring", zero: before.at, pitcher: before.pitcher };
      if (weight - before.at > -RISES || forMs < LANDED_MS) return before;
      return { type: "waiting", empty: before.empty, seen: before.pitcher };
    }
    case "zeroing":
      return Math.abs(weight) <= RISES ? { type: "pouring", zero: 0, pitcher: before.pitcher } : before;
    case "pouring": {
      const milk = weight - before.zero;
      if (milk < -before.pitcher / 2) {
        if (forMs < LIFTED_MS) return before;
        const { pitcher, briefly } = before;
        // Somebody in a hurry poured, and lifted it at once.
        if (briefly !== undefined) return { type: "lifted", empty: weight, pitcher, grams: briefly };
        return { type: "waiting", empty: weight, seen: pitcher };
      }
      if (forMs < BRIEFLY_MS) return before;
      const { zero, pitcher } = before;
      if (milk <= MILK) return before.briefly === undefined ? before : { type: "pouring", zero, pitcher };
      if (forMs >= POURED_MS) return { type: "weighed", zero, pitcher, grams: milk };
      return Math.abs(milk - (before.briefly ?? 0)) < ANOTHER ? before : { ...before, briefly: milk };
    }
    case "weighed": {
      const milk = weight - before.zero;
      const { pitcher, grams, zero } = before;
      if (milk < -pitcher / 2) return forMs < LIFTED_MS ? before : { type: "lifted", empty: weight, pitcher, grams };
      if (forMs < CHANGED_MS || Math.abs(milk - grams) < ANOTHER) return before;
      // Poured out, so it starts over with the same pitcher.
      return milk > MILK ? { ...before, grams: milk } : { type: "pouring", zero, pitcher };
    }
    case "lifted": {
      if (isZeroed(before.empty, weight)) return { ...before, empty: 0 };
      const zero = before.empty + before.pitcher;
      const milk = weight - zero;
      if (milk < -before.pitcher / 2 || forMs < CHANGED_MS) return before;
      const { pitcher } = before;
      return milk > MILK ? { type: "weighed", zero, pitcher, grams: milk } : { type: "pouring", zero, pitcher };
    }
  }
}

function waiting(before: Weighing & { type: "waiting" }, weight: number, forMs: number): Weighing {
  const { empty, ignores, seen } = before;
  if (ignores !== undefined && Math.abs(weight - ignores) < RISES) return before;
  const on = weight - empty;
  // The same pitcher again, so there's nothing to ask.
  const isSeen = seen !== undefined && Math.abs(on - seen) <= SAME;
  if (isZeroed(empty, weight) && !isSeen) return { type: "waiting", empty: 0, seen };
  if (forMs < LANDED_MS) return before;
  if (isSeen) return { type: "pouring", zero: weight, pitcher: seen };
  if (on < -ANOTHER) return { type: "waiting", empty: weight, seen };
  if (on < PITCHER) return ignores === undefined ? before : { type: "waiting", empty, seen };
  // It was zeroed on the scale itself with the pitcher on it, because this isn't the pitcher.
  if (seen !== undefined && on > MILK) {
    return { type: "weighed", zero: empty, pitcher: seen, grams: on };
  }
  return { type: "pitcher", empty, at: weight, pitcher: on };
}

/** Somebody zeroed the scale with nothing on it. A scale is never exactly at 0 otherwise. */
const isZeroed = (empty: number, weight: number) => empty < -PITCHER / 2 && Math.abs(weight) < 0.5;

/** What the scale says when there's nothing on it. */
export function emptyScale(weighing: Weighing): number {
  if (weighing.type === "weighed" || weighing.type === "pouring") return weighing.zero - weighing.pitcher;
  return weighing.type === "zeroing" ? 0 : weighing.empty;
}

/** Starts over. What's on the scale now doesn't count until it changes. */
export function weighAgain(before: Weighing, weight: number | undefined): Weighing {
  const empty = emptyScale(before);
  const seen = before.type === "waiting" ? before.seen : before.pitcher;
  return { type: "waiting", empty, seen, ignores: weight };
}

/** Whether what's on the scale is still the finished shot, which weighed this much. It could also be milk, after a calibration. */
export const isShotThere = (weighing: Weighing, shot: number | undefined): boolean =>
  weighing.type === "waiting" &&
  weighing.ignores !== undefined &&
  shot !== undefined &&
  Math.abs(weighing.ignores - shot) <= SAME;

/** What's in the pitcher, as far as it's known. */
export function milkIn(weighing: Weighing, weight: number | undefined): number | undefined {
  if (weighing.type === "weighed" || weighing.type === "lifted") return weighing.grams;
  return weighing.type === "pouring" && weight !== undefined ? Math.max(0, weight - weighing.zero) : undefined;
}
