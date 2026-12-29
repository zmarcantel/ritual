// What Ritual remembers about cleaning: what was done and when, and how far one is.

import type { LoadedProfile } from "../station/machine.ts";
import { isParts, type Parts } from "./kept.ts";

export const CLEANING_STEPS = ["detergent", "run", "rinse", "waterOnly"] as const;
export type CleaningStep = (typeof CLEANING_STEPS)[number];
/** Without detergent. The first step is still there, to put the basket in, and to choose. */
export const STEPS_WITHOUT_DETERGENT: readonly CleaningStep[] = ["detergent", "run"];

/** A cleaning that somebody is doing. */
export interface Underway {
  /** The title of its profile. */
  readonly title: string;
  readonly step: CleaningStep | "done";
  /** Otherwise it's a single run with only water, and there's nothing to rinse. */
  readonly usesDetergent: boolean;
  /** From the first water on, until a whole run without detergent. */
  readonly hasDetergent: boolean;
  /** The last run didn't get to its end. */
  readonly wasStopped: boolean;
}

export interface Cleanings {
  /** When each was last done, by title, in ms. */
  readonly done: Readonly<Record<string, number>>;
  /** How long one run of it took here, in seconds. A profile only says how long it takes at most. */
  readonly took: Readonly<Record<string, number>>;
  readonly underway: Underway | undefined;
  /** What the machine brewed with before, because the cleaning takes its place. */
  readonly recipe: LoadedProfile | undefined;
}
export const NO_CLEANINGS: Cleanings = { done: {}, took: {}, underway: undefined, recipe: undefined };

export function readCleanings(kept: Parts): Cleanings {
  const { recipe } = kept;
  const profile = isParts(recipe) ? recipe.profile : undefined;
  const isWhole = isParts(profile) && typeof profile.title === "string" && Array.isArray(profile.steps);
  return {
    done: numbersIn(kept.done),
    took: numbersIn(kept.took),
    underway: readUnderway(kept.underway),
    recipe: isWhole ? (recipe as LoadedProfile) : undefined,
  };
}

/** One without detergent isn't worth going back to. */
function readUnderway(kept: unknown): Underway | undefined {
  if (!isParts(kept) || typeof kept.title !== "string" || kept.hasDetergent !== true) return undefined;
  const step = kept.step === "waterOnly" ? "waterOnly" : "rinse";
  // Nobody saw how a run ended if Ritual was closed during it.
  const wasStopped = kept.wasStopped === true || kept.step === "run";
  return { title: kept.title, step, usesDetergent: true, hasDetergent: true, wasStopped };
}

function numbersIn(kept: unknown): Readonly<Record<string, number>> {
  const entries = Object.entries(isParts(kept) ? kept : {});
  return Object.fromEntries(entries.filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}
