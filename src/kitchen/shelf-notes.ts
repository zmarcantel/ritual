// What Ritual remembers about coffees. The coffees and bags themselves are Decaid's, so that other skins see them too.

import { grindOf } from "../station/grind-of.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { BagId, CoffeeId } from "../station/coffees.ts";
import type { BurrsId, GrinderRecordId } from "../station/grinder.ts";
import { isParts, type Parts } from "./kept.ts";

/** How somebody makes a coffee. It only changes when they say so. */
export interface CoffeeRecipe {
  readonly dose: number;
  readonly targetYield: number;
  readonly grind: string | undefined;
  readonly temperature: number | undefined;
  /** All of it, so that it still works when the profile is changed or removed in Decaid. */
  readonly profile: LoadedProfile["profile"] | undefined;
}

/** For whoever never said what grinds their coffee. */
export const WITHOUT_GRINDER = "without";
/** A number on one grinder means nothing on another, nor with other burrs. */
export type GrindKey = BurrsId | typeof WITHOUT_GRINDER;
export type Grinds = { readonly [Key in GrindKey]?: string };

export interface ShelfNotes {
  /** In the drink that's being made. */
  readonly chosen: CoffeeId | undefined;
  /** For the next drink, because this one's shot is pulled already. */
  readonly next: CoffeeId | undefined;
  /** What a drink starts with after a break. */
  readonly usual: CoffeeId | undefined;
  readonly recipes: Readonly<Record<CoffeeId, Omit<CoffeeRecipe, "grind">>>;
  /** The rest of each recipe. */
  readonly grinds: Readonly<Record<CoffeeId, Grinds>>;
  /** The one that somebody uses. */
  readonly grinder: GrinderRecordId | undefined;
  /** The bag that shots take their dose from. Without one, it's the oldest. */
  readonly bagInUse: Readonly<Record<CoffeeId, BagId>>;
  /** Off for whoever doesn't care how much is left. */
  readonly countsBags: boolean;
  /** A bag that no shot was made from yet. */
  readonly freshBag: BagId | undefined;
  /** What the last shot was ground at, so where each grinder was left. */
  readonly grinderAt: Grinds;
}
export const EMPTY_SHELF: ShelfNotes = {
  chosen: undefined,
  next: undefined,
  usual: undefined,
  recipes: {},
  grinds: {},
  grinder: undefined,
  bagInUse: {},
  countsBags: true,
  freshBag: undefined,
  grinderAt: {},
};

export function readShelfNotes(kept: Parts): ShelfNotes {
  const id = <Id extends string>(value: unknown) => (typeof value === "string" ? (value as Id) : undefined);
  const recipes = Object.entries(isParts(kept.recipes) ? kept.recipes : {}).flatMap(([coffee, raw]) => {
    const recipe = isParts(raw) ? readRecipe(raw) : undefined;
    return recipe ? [[coffee, recipe] as const] : [];
  });
  const inUse = Object.entries(isParts(kept.bagInUse) ? kept.bagInUse : {}).filter(
    ([, bag]) => typeof bag === "string",
  );
  return {
    chosen: id<CoffeeId>(kept.chosen),
    next: id<CoffeeId>(kept.next),
    usual: id<CoffeeId>(kept.usual),
    recipes: Object.fromEntries(recipes),
    grinds: Object.fromEntries(
      Object.entries(isParts(kept.grinds) ? kept.grinds : {}).map(([coffee, raw]) => [coffee, readGrinds(raw)]),
    ),
    grinder: id<GrinderRecordId>(kept.grinder),
    bagInUse: Object.fromEntries(inUse) as ShelfNotes["bagInUse"],
    countsBags: kept.countsBags !== false,
    freshBag: id<BagId>(kept.freshBag),
    grinderAt: readGrinds(kept.grinderAt),
  };
}

const readGrinds = (raw: unknown) =>
  Object.fromEntries(
    Object.entries(isParts(raw) ? raw : {}).flatMap(([key, value]) => {
      const grind = grindOf(value);
      return grind === undefined ? [] : [[key, grind]];
    }),
  ) as Grinds;

function readRecipe({ dose, targetYield, temperature, profile }: Parts): Omit<CoffeeRecipe, "grind"> | undefined {
  if (typeof dose !== "number" || typeof targetYield !== "number") return undefined;
  const isProfile = isParts(profile) && typeof profile.title === "string" && Array.isArray(profile.steps);
  return {
    dose,
    targetYield,
    temperature: typeof temperature === "number" ? temperature : undefined,
    profile: isProfile ? (profile as unknown as CoffeeRecipe["profile"]) : undefined,
  };
}
