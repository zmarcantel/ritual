// What Ritual remembers about coffees. The coffees and bags themselves are Decaid's, so that other skins see them too.

import type { LoadedProfile } from "../station/machine.ts";
import type { BagId, CoffeeId } from "../station/coffees.ts";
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

export interface ShelfNotes {
  /** In the drink that's being made. */
  readonly chosen: CoffeeId | undefined;
  /** For the next drink, because this one's shot is pulled already. */
  readonly next: CoffeeId | undefined;
  /** What a drink starts with after a break. */
  readonly usual: CoffeeId | undefined;
  readonly recipes: Readonly<Record<CoffeeId, CoffeeRecipe>>;
  /** The bag that shots take their dose from. Without one, it's the oldest. */
  readonly bagInUse: Readonly<Record<CoffeeId, BagId>>;
  /** Off for whoever doesn't care how much is left. */
  readonly countsBags: boolean;
  /** A bag that no shot was made from yet. */
  readonly freshBag: BagId | undefined;
  /** What the last shot was ground at, so where the grinder was left. */
  readonly grinderAt: string | undefined;
}
export const EMPTY_SHELF: ShelfNotes = {
  chosen: undefined,
  next: undefined,
  usual: undefined,
  recipes: {},
  bagInUse: {},
  countsBags: true,
  freshBag: undefined,
  grinderAt: undefined,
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
    bagInUse: Object.fromEntries(inUse) as ShelfNotes["bagInUse"],
    countsBags: kept.countsBags !== false,
    freshBag: id<BagId>(kept.freshBag),
    grinderAt: id<string>(kept.grinderAt),
  };
}

function readRecipe({ dose, targetYield, grind, temperature, profile }: Parts): CoffeeRecipe | undefined {
  if (typeof dose !== "number" || typeof targetYield !== "number") return undefined;
  const isProfile = isParts(profile) && typeof profile.title === "string" && Array.isArray(profile.steps);
  return {
    dose,
    targetYield,
    grind: typeof grind === "string" ? grind : undefined,
    temperature: typeof temperature === "number" ? temperature : undefined,
    profile: isProfile ? (profile as unknown as CoffeeRecipe["profile"]) : undefined,
  };
}
