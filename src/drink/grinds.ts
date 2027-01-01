// Which grinder is in use, and what a coffee is ground at on it.

import { within } from "../components/range.ts";
import { WITHOUT_GRINDER, type GrindKey, type Grinds, type ShelfNotes } from "../kitchen/shelf-notes.ts";
import type { CoffeeId } from "../station/coffees.ts";
import { burrsOf, type Burrs, type GrinderRecord, type GrinderRecordId } from "../station/grinder.ts";
import { GRINDS } from "./recipe.ts";

export interface GrinderUsed {
  readonly grinder: GrinderRecord;
  readonly burrs: Burrs;
}

/** Only one that somebody chose. Decaid can have records of grinders that they don't have any more. */
export function grinderUsed(
  records: readonly GrinderRecord[],
  id: GrinderRecordId | undefined,
): GrinderUsed | undefined {
  const grinder = records.find((record) => record.id === id);
  return grinder && { grinder, burrs: burrsOf(grinder) };
}

export const keyOf = (used: GrinderUsed | undefined): GrindKey => used?.burrs.id ?? WITHOUT_GRINDER;

/** Everything that's known at one place, also at another, such as for the first grinder that somebody adds. */
export function copyGrinds(
  notes: ShelfNotes,
  from: GrindKey,
  to: GrindKey,
): Pick<ShelfNotes, "grinds" | "grinderAt" | "dialIns" | "inDrinks"> {
  const copied = (grinds: Grinds): Grinds => (grinds[from] === undefined ? grinds : { ...grinds, [to]: grinds[from] });
  return {
    grinds: Object.fromEntries(Object.entries(notes.grinds).map(([coffee, grinds]) => [coffee, copied(grinds)])),
    grinderAt: copied(notes.grinderAt),
    dialIns: Object.fromEntries(
      Object.entries(notes.dialIns).map(([coffee, all]) => [
        coffee,
        Object.fromEntries(Object.entries(all).map(([title, one]) => [title, { ...one, grinds: copied(one.grinds) }])),
      ]),
    ),
    inDrinks: Object.fromEntries(
      Object.entries(notes.inDrinks).map(([coffee, drinks]) => [
        coffee,
        Object.fromEntries(
          Object.entries(drinks).flatMap(([kind, one]) =>
            one ? [[kind, { ...one, grinds: copied(one.grinds) }]] : [],
          ),
        ),
      ]),
    ),
  };
}

/** Whether all that's known is a number, and not which grinder it's from. */
export const isGrinderUnknown = (grinds: Grinds): boolean => Object.keys(grinds).join() === WITHOUT_GRINDER;

/** Some grinders aren't set by a plain number, and there's nothing to work out from those. */
function numberIn(grind: string | undefined): number | undefined {
  const number = Number(grind);
  return grind !== undefined && grind.trim() !== "" && number > 0 ? number : undefined;
}

/**
 * What a coffee may need on a grinder that it was never on: as much more or less than on another grinder as the other
 * coffees need. If nobody knows which grinder its number is from, it may well be this one. `undefined` if there's nothing to go by.
 */
export function guessGrind(all: ShelfNotes["grinds"], coffee: CoffeeId, key: GrindKey, step: number) {
  for (const [other, grind] of Object.entries(all[coffee] ?? {}) as [GrindKey, string][]) {
    const number = numberIn(grind);
    if (other === key || number === undefined) continue;
    const ratios = Object.values(all)
      .flatMap((grinds) => {
        const [here, there] = [numberIn(grinds[key]), numberIn(grinds[other])];
        return here === undefined || there === undefined ? [] : [here / there];
      })
      .sort((a, b) => a - b);
    // The one in the middle, so that a single odd one doesn't matter.
    const ratio = ratios[Math.floor(ratios.length / 2)];
    if (ratio !== undefined) return String(within({ ...GRINDS, step }, number * ratio));
  }
  const grinds = all[coffee];
  return grinds && isGrinderUnknown(grinds) ? grinds[WITHOUT_GRINDER] : undefined;
}
