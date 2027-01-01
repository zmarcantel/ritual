// What's on the scale while milk is weighed, worked out from its readings alone. The guide's page on how it behaves has the rules.

import { isCupGone } from "../station/cup.ts";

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
/** A difference that can be seen on the scale's display, and not only its last digit going back and forth. */
const SEEN = 0.3;
/** A pour that has begun, and not a hand on the pitcher. */
const RISES = 3;

/** How long something has to stay the same before it counts, in ms. */
const LANDED_MS = 500;
const POURED_MS = 1_000;
/** Long enough to go by, if the pitcher is lifted before `POURED_MS`. */
const BRIEFLY_MS = 300;
const CHANGED_MS = 600;
const LIFTED_MS = 1_000;
/** Once the cup is off, somebody may carry the scale to where the milk is, and it wobbles all the way. */
const SETTLED_MS = 2_000;
/** What such a wobble can add, in g. It's less than any pitcher weighs. */
const WOBBLE = 60;

/** What was on the scale before, and doesn't count until it changes. `at` is what the scale said. */
interface Ignored {
  /** The cup may have been lifted just now, and then `at` is what the scale said with it. */
  readonly what: "cup" | "liftedCup" | "other";
  readonly at: number;
}

/** A pitcher that was here. */
interface Seen {
  readonly pitcher: number;
  /** Otherwise it could also have been zeroed on the scale itself, and still be there. */
  readonly isLifted: boolean;
  /** Only its weight says that it's the pitcher. It was never zeroed, and no milk was weighed in it. */
  readonly isGuess?: boolean;
}

/** Every weight is as the scale says it, except for `pitcher` and `grams`, which are what those really weigh. */
export type Weighing =
  /** Nothing yet, or nothing that counts. */
  | {
      readonly type: "waiting";
      /** What the scale says when it's empty. */
      readonly empty: number;
      readonly ignores?: Ignored | undefined;
      readonly seen?: Seen | undefined;
      /** What the cup with the finished shot weighs, once it was lifted. So it isn't taken for a pitcher when it comes back. */
      readonly cup?: number | undefined;
      /** The cup has just gone, and the scale hasn't been still since. `landed` may be the pitcher, for somebody who pours at once. */
      readonly unsettled?: { readonly landed?: number } | undefined;
    }
  /** Something heavy, and most likely the empty pitcher. `at` is what the scale said. */
  | { readonly type: "pitcher"; readonly empty: number; readonly at: number; readonly pitcher: number }
  /** The scale was asked to zero. */
  | { readonly type: "zeroing"; readonly pitcher: number; readonly from: number; readonly cup?: number | undefined }
  /** `zero` is what the scale says with only the pitcher on it. */
  | {
      readonly type: "pouring";
      readonly zero: number;
      readonly pitcher: number;
      /** The milk that it last said for a moment, in g. */
      readonly briefly?: number | undefined;
      /** It only got heavier, which could also be a hand, or the scale being moved. Then it goes back. */
      readonly isGuess?: boolean;
    }
  | ({ readonly type: "weighed"; readonly zero: number; readonly pitcher: number } & Weighed)
  /** The pitcher is under the steam wand. */
  | ({ readonly type: "lifted"; readonly empty: number; readonly pitcher: number } & Weighed);

interface Weighed {
  /** What the steam's time goes by, so it stays the same when only a splash is added. */
  readonly grams: number;
  /** What the scale has said since then, if that's slightly different. Somebody compares it with the scale's own display. */
  readonly says?: number;
}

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

export const WAITING: Weighing & { type: "waiting" } = { type: "waiting", empty: 0 };

/** What it is now, given what it was. The same object if nothing changed. */
export function weigh(before: Weighing, { weight, forMs }: Steady): Weighing {
  switch (before.type) {
    case "waiting":
      return waiting(before, weight, forMs);
    case "pitcher": {
      // Zeroed on the scale itself, where the empty scale wasn't at 0. Going up to that isn't milk.
      if (isZeroed(before.empty, weight) && Math.abs(before.at) > RISES) {
        return forMs < LANDED_MS ? before : { type: "pouring", zero: 0, pitcher: before.pitcher };
      }
      if (weight - before.at > RISES) {
        return { type: "pouring", zero: before.at, pitcher: before.pitcher, isGuess: true };
      }
      if (weight - before.at > -RISES || forMs < LANDED_MS) return before;
      // At 0, it could also have been zeroed on the scale itself.
      const isLifted = Math.abs(before.empty) > RISES && Math.abs(weight - before.empty) <= RISES;
      return { type: "waiting", empty: before.empty, seen: { pitcher: before.pitcher, isLifted, isGuess: true } };
    }
    case "zeroing": {
      if (Math.abs(weight) > RISES) return before;
      // There was nothing on it.
      if (before.pitcher < PITCHER) return { type: "waiting", empty: 0, cup: before.cup };
      return { type: "pouring", zero: 0, pitcher: before.pitcher };
    }
    case "pouring": {
      const milk = weight - before.zero;
      if (isGone(milk)) {
        if (forMs < LIFTED_MS) return before;
        const { briefly } = before;
        const pitcher = -milk;
        // Somebody in a hurry poured, and lifted it at once.
        if (briefly !== undefined) return { type: "lifted", empty: weight, pitcher, grams: briefly };
        return { type: "waiting", empty: weight, seen: { pitcher, isLifted: true, isGuess: before.isGuess } };
      }
      if (forMs < BRIEFLY_MS) return before;
      const { zero, pitcher, isGuess } = before;
      if (isGuess && milk < RISES && forMs >= LANDED_MS) {
        return { type: "pitcher", empty: zero - pitcher, at: weight, pitcher: pitcher + milk };
      }
      if (milk <= MILK) return before.briefly === undefined ? before : { ...before, briefly: undefined };
      if (forMs >= POURED_MS) return { type: "weighed", zero, pitcher, grams: milk };
      return Math.abs(milk - (before.briefly ?? 0)) < ANOTHER ? before : { ...before, briefly: milk };
    }
    case "weighed": {
      const milk = weight - before.zero;
      const { pitcher, grams, zero, says = grams } = before;
      if (isGone(milk)) {
        return forMs < LIFTED_MS ? before : { type: "lifted", empty: weight, pitcher: -milk, grams, says };
      }
      if (Math.abs(milk - grams) < ANOTHER) {
        return forMs < BRIEFLY_MS || Math.abs(milk - says) < SEEN ? before : { ...before, says: milk };
      }
      if (forMs < CHANGED_MS) return before;
      // Poured out, so it starts over with the same pitcher.
      return milk > MILK ? { type: "weighed", zero, pitcher, grams: milk } : { type: "pouring", zero, pitcher };
    }
    case "lifted": {
      if (isZeroed(before.empty, weight)) return { ...before, empty: 0 };
      const zero = before.empty + before.pitcher;
      const milk = weight - zero;
      if (isGone(milk) || forMs < CHANGED_MS) return before;
      const { pitcher } = before;
      return milk > MILK ? { type: "weighed", zero, pitcher, grams: milk } : { type: "pouring", zero, pitcher };
    }
  }
}

function waiting(before: Weighing & { type: "waiting" }, weight: number, forMs: number): Weighing {
  const { empty, ignores, seen, unsettled } = before;
  if (ignores !== undefined && Math.abs(weight - ignores.at) < RISES) return before;
  const on = weight - empty;
  // The same pitcher again, so there's nothing to ask.
  const isSeen = seen !== undefined && Math.abs(on - seen.pitcher) <= SAME;
  const lifted = seen && { ...seen, isLifted: true };
  if (isZeroed(empty, weight) && !isSeen) return { type: "waiting", empty: 0, seen: lifted, cup: before.cup };
  if (forMs < LANDED_MS) return before;
  if (isSeen) {
    return seen.isGuess
      ? { type: "pitcher", empty, at: weight, pitcher: on }
      : { type: "pouring", zero: weight, pitcher: seen.pitcher };
  }
  const wasCup = ignores !== undefined && ignores.what !== "other";
  const cup = wasCup && weight < ignores.at ? ignores.at - weight : before.cup;
  if (cup !== undefined && Math.abs(on - cup) < ANOTHER) {
    return { type: "waiting", empty, seen, cup, ignores: { what: "cup", at: weight } };
  }
  if (on < -ANOTHER) {
    // It was still on its way off, so the cup weighs more than it seemed to.
    if (unsettled && !wasCup) return { ...before, empty: weight, seen: lifted, cup: cup && cup - on, unsettled: {} };
    return { type: "waiting", empty: weight, seen: lifted, cup, unsettled: wasCup ? {} : undefined };
  }
  if (unsettled) {
    const { landed } = unsettled;
    if (landed !== undefined && on - landed > MILK) {
      return forMs < POURED_MS
        ? before
        : { type: "weighed", zero: empty + landed, pitcher: landed, grams: on - landed };
    }
    if (forMs < SETTLED_MS) {
      const now = on < WOBBLE ? undefined : on;
      return now === landed ? before : { ...before, unsettled: now === undefined ? {} : { landed: now } };
    }
    if (on < WOBBLE) return { type: "waiting", empty: weight, seen, cup: cup && cup - on };
  }
  if (on < PITCHER) return ignores === undefined ? before : { type: "waiting", empty, seen, cup };
  if (seen?.isLifted && on - seen.pitcher > MILK) {
    return { type: "weighed", zero: empty + seen.pitcher, pitcher: seen.pitcher, grams: on - seen.pitcher };
  }
  // It was zeroed on the scale itself with the pitcher on it, because this isn't the pitcher.
  if (seen?.isLifted === false && on > MILK) {
    return { type: "weighed", zero: empty, pitcher: seen.pitcher, grams: on };
  }
  return { type: "pitcher", empty, at: weight, pitcher: on };
}

/** Nobody can pour out more milk than there was, so the pitcher itself was lifted. */
const isGone = (milk: number) => milk < -PITCHER / 2;

/** Somebody zeroed the scale with nothing on it. A scale is never exactly at 0 otherwise. */
const isZeroed = (empty: number, weight: number) => empty < -PITCHER / 2 && Math.abs(weight) < 0.5;

/** What the scale says when there's nothing on it. */
export function emptyScale(weighing: Weighing): number {
  if (weighing.type === "weighed" || weighing.type === "pouring") return weighing.zero - weighing.pitcher;
  return weighing.type === "zeroing" ? 0 : weighing.empty;
}

/** The milk's turn. What's on the scale then is the finished shot, if it weighs as much as that did. */
export function begin(weight: number | undefined, shot: number | undefined): Weighing {
  if (weight === undefined) return WAITING;
  // Lifting it is what brought them here. What it weighs is known once the scale is steady.
  if (shot !== undefined && isCupGone(weight, shot)) return { ...WAITING, ignores: { what: "liftedCup", at: shot } };
  const isCup = shot !== undefined && Math.abs(weight - shot) <= SAME;
  return { ...WAITING, ignores: { what: isCup ? "cup" : "other", at: weight } };
}

/** Starts over with the pitcher. What's on the scale now doesn't count until it changes. */
export function weighAgain(before: Weighing, weight: number | undefined): Weighing {
  const seen = before.type === "waiting" ? before.seen : { pitcher: before.pitcher, isLifted: true };
  const ignores = weight === undefined ? undefined : ({ what: "other", at: weight } as const);
  return { type: "waiting", empty: emptyScale(before), seen, ignores };
}

/** The scale was zeroed with whatever is on it, when it said `was`. That changes what it says, and nothing else. */
export function afterZero(weighing: Weighing, was: number): Weighing {
  switch (weighing.type) {
    case "waiting": {
      const { empty, ignores } = weighing;
      return { ...weighing, empty: empty - was, ignores: ignores && { ...ignores, at: ignores.at - was } };
    }
    case "pitcher":
      return { ...weighing, empty: weighing.empty - was, at: weighing.at - was };
    case "pouring":
    case "weighed":
      return { ...weighing, zero: weighing.zero - was };
    case "lifted":
      return { ...weighing, empty: weighing.empty - was };
    case "zeroing":
      return weighing;
  }
}

/** What's under the spout while a drink waits for its milk. */
export type UnderSpout =
  | "finishedShot"
  /** Or its milk. */
  | "pitcher"
  | "nothing"
  /** Something that nobody knows, and it could well be another cup. */
  | "other";

/** `weight` is what the scale says. A negative one is most often a scale that was zeroed with the cup that's gone now. */
export function underSpout(weighing: Weighing, weight: number): UnderSpout {
  switch (weighing.type) {
    case "pouring":
    case "weighed":
    case "zeroing":
      return "pitcher";
    // It's heavy, and that's all that anybody knows.
    case "pitcher":
      return "other";
    case "waiting":
    case "lifted": {
      if (isShotThere(weighing)) return "finishedShot";
      return weight - weighing.empty < PITCHER ? "nothing" : "other";
    }
  }
}

/** Whether the finished shot is still on the scale, or back on it. */
export const isShotThere = (weighing: Weighing): boolean =>
  weighing.type === "waiting" && weighing.ignores?.what === "cup";

/** What's in the pitcher, as far as it's known. */
export function milkIn(weighing: Weighing, weight: number | undefined): number | undefined {
  if (weighing.type === "weighed" || weighing.type === "lifted") return weighing.says ?? weighing.grams;
  return weighing.type === "pouring" && weight !== undefined ? Math.max(0, weight - weighing.zero) : undefined;
}
