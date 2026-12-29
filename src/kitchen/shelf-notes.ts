// What Ritual remembers about coffees. The coffees and bags themselves are Decaid's, so that other skins see them too.

import { grindOf } from "../station/grind-of.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { BagId, CoffeeId } from "../station/coffees.ts";
import type { BurrsId, GrinderRecordId } from "../station/grinder.ts";
import { readOwnShot, type DrinkKind, type OwnDrinkId, type OwnShot } from "./drinks.ts";
import { isParts, type Parts } from "./kept.ts";
import type { StyleId } from "./tweaks.ts";

/** How somebody makes a coffee. It only changes when they say so. */
export interface CoffeeRecipe {
  readonly dose: number;
  readonly targetYield: number;
  readonly grind: string | undefined;
  readonly temperature: number | undefined;
  /** All of it, so that it still works when the profile is changed or removed in Decaid. */
  readonly profile: LoadedProfile["profile"] | undefined;
}
/** The title of the profile that something was dialed in with. A grind that's right for one is wrong for another. */
export type ProfileTitle = string;
/** What a coffee needs with one profile. */
export type DialIn = Omit<CoffeeRecipe, "grind" | "profile">;
export interface SavedRecipe extends DialIn {
  /** Its own, in place of the drink's. */
  readonly profile: CoffeeRecipe["profile"];
  /** The first profile that it was dialed in with. For the others, see `dialIns`. */
  readonly dialedWith?: ProfileTitle | undefined;
}
export interface OtherDialIn extends DialIn {
  readonly grinds: Grinds;
}

/** For whoever never said what grinds their coffee. */
export const WITHOUT_GRINDER = "without";
/** A number on one grinder means nothing on another, nor with other burrs. */
export type GrindKey = BurrsId | typeof WITHOUT_GRINDER;
export type Grinds = { readonly [Key in GrindKey]?: string };

/** What somebody saved for one coffee in one drink. */
export interface InDrink {
  readonly shot: OwnShot;
  readonly grinds: Grinds;
  readonly dialedWith?: ProfileTitle | undefined;
}

export interface ShelfNotes {
  /** In the drink that's being made. */
  readonly chosen: CoffeeId | undefined;
  /** For the next drink, because this one's shot is pulled already. */
  readonly next: CoffeeId | undefined;
  /** What a drink starts with after a break. */
  readonly usual: CoffeeId | undefined;
  readonly recipes: Readonly<Record<CoffeeId, SavedRecipe>>;
  /** The rest of each recipe. */
  readonly grinds: Readonly<Record<CoffeeId, Grinds>>;
  /** The same with other profiles than the first. */
  readonly dialIns: Readonly<Record<CoffeeId, Readonly<Record<ProfileTitle, OtherDialIn>>>>;
  /** For drinks whose shot isn't the coffee's, such as a lungo. Saving one of those leaves the coffee's recipe as it is. */
  readonly inDrinks: Readonly<Record<CoffeeId, { readonly [Kind in DrinkKind]?: InDrink }>>;
  /** Which drink the recipe in the machine is for. */
  readonly madeFor: DrinkKind | undefined;
  /** Which style is in that recipe, if one changes the shot. */
  readonly madeWith: StyleId | undefined;
  /** Without a coffee, what to go back to after a drink with its own shot, or a style. */
  readonly plain: CoffeeRecipe | undefined;
  /** The one that somebody uses. */
  readonly grinder: GrinderRecordId | undefined;
  /** The bag that shots take their dose from. Without one, it's the oldest. */
  readonly bagInUse: Readonly<Record<CoffeeId, BagId>>;
  /**
   * Bags that Ritual opened by itself, because Decaid keeps a shot with a bag and there was none. They have no weight, and nobody sees
   * one before a shot was made from it.
   */
  readonly unseenBags: Readonly<Record<CoffeeId, BagId>>;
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
  dialIns: {},
  inDrinks: {},
  madeFor: undefined,
  madeWith: undefined,
  plain: undefined,
  grinder: undefined,
  bagInUse: {},
  unseenBags: {},
  countsBags: true,
  freshBag: undefined,
  grinderAt: {},
};

export function readShelfNotes(kept: Parts): ShelfNotes {
  const id = <Id extends string>(value: unknown) => (typeof value === "string" ? (value as Id) : undefined);
  const recipes = Object.entries(isParts(kept.recipes) ? kept.recipes : {}).flatMap(([coffee, raw]) => {
    const recipe = isParts(raw) ? readRecipe(raw) : undefined;
    if (!recipe || !isParts(raw)) return [];
    // Until 0.5, every coffee had a profile.
    const dialedWith = textOrNone(raw.dialedWith) ?? recipe.profile?.title ?? undefined;
    return [[coffee, { ...recipe, dialedWith }] as const];
  });
  return {
    chosen: id<CoffeeId>(kept.chosen),
    next: id<CoffeeId>(kept.next),
    usual: id<CoffeeId>(kept.usual),
    recipes: Object.fromEntries(recipes),
    grinds: Object.fromEntries(
      Object.entries(isParts(kept.grinds) ? kept.grinds : {}).map(([coffee, raw]) => [coffee, readGrinds(raw)]),
    ),
    dialIns: Object.fromEntries(
      Object.entries(isParts(kept.dialIns) ? kept.dialIns : {}).map(([coffee, raw]) => [coffee, readDialIns(raw)]),
    ),
    inDrinks: Object.fromEntries(
      Object.entries(isParts(kept.inDrinks) ? kept.inDrinks : {}).map(([coffee, raw]) => [coffee, readInDrinks(raw)]),
    ),
    madeFor: id<DrinkKind>(kept.madeFor),
    madeWith: id<StyleId>(kept.madeWith),
    plain: readPlain(kept.plain),
    grinder: id<GrinderRecordId>(kept.grinder),
    bagInUse: readBags(kept.bagInUse),
    unseenBags: readBags(kept.unseenBags),
    countsBags: kept.countsBags !== false,
    freshBag: id<BagId>(kept.freshBag),
    grinderAt: readGrinds(kept.grinderAt),
  };
}

const readBags = (raw: unknown) =>
  Object.fromEntries(Object.entries(isParts(raw) ? raw : {}).filter(([, bag]) => typeof bag === "string")) as Readonly<
    Record<CoffeeId, BagId>
  >;

const textOrNone = (value: unknown) => (typeof value === "string" ? value : undefined);
const readDialIns = (raw: unknown): ShelfNotes["dialIns"][CoffeeId] =>
  Object.fromEntries(
    Object.entries(isParts(raw) ? raw : {}).flatMap(([title, one]) => {
      const recipe = isParts(one) ? readRecipe(one) : undefined;
      if (!recipe || !isParts(one)) return [];
      const { dose, targetYield, temperature } = recipe;
      return [[title, { dose, targetYield, temperature, grinds: readGrinds(one.grinds) }]];
    }),
  );
const readInDrinks = (raw: unknown): ShelfNotes["inDrinks"][CoffeeId] =>
  Object.fromEntries(
    Object.entries(isParts(raw) ? raw : {}).flatMap(([kind, one]) =>
      isParts(one)
        ? [
            [
              kind,
              {
                shot: readOwnShot(isParts(one.shot) ? one.shot : {}),
                grinds: readGrinds(one.grinds),
                dialedWith: textOrNone(one.dialedWith),
              },
            ],
          ]
        : [],
    ),
  );
function readPlain(raw: unknown): CoffeeRecipe | undefined {
  const recipe = isParts(raw) ? readRecipe(raw) : undefined;
  return recipe && isParts(raw) ? { ...recipe, grind: grindOf(raw.grind) } : undefined;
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

/**
 * A new drink that was made of another one, which is in the machine now. What each coffee has of its own in the old one comes along,
 * but not in place of what the new one was made for.
 */
export function withDrinkOf(notes: ShelfNotes, from: DrinkKind, id: OwnDrinkId, its: OwnShot): ShelfNotes {
  const without = ({ shot, grinds, dialedWith }: InDrink): InDrink => ({
    shot: {
      dose: its.dose === undefined ? shot.dose : undefined,
      ratio: its.ratio === undefined ? shot.ratio : undefined,
      temperature: its.temperature === undefined && !its.profile ? shot.temperature : undefined,
      profile: its.profile ? undefined : shot.profile,
    },
    grinds,
    dialedWith,
  });
  const inDrinks = Object.entries(notes.inDrinks).map(([coffee, all]) => {
    const old = all[from];
    return [coffee, old ? { ...all, [id]: without(old) } : all];
  });
  return {
    ...notes,
    inDrinks: Object.fromEntries(inDrinks) as ShelfNotes["inDrinks"],
    madeFor: notes.madeFor === from ? id : notes.madeFor,
  };
}
/** Takes that back. */
export function withoutDrinkOf(notes: ShelfNotes, from: DrinkKind, id: OwnDrinkId): ShelfNotes {
  const inDrinks = Object.entries(notes.inDrinks).map(([coffee, all]) => [
    coffee,
    Object.fromEntries(Object.entries(all).filter(([kind]) => kind !== id)),
  ]);
  return {
    ...notes,
    inDrinks: Object.fromEntries(inDrinks) as ShelfNotes["inDrinks"],
    madeFor: notes.madeFor === id ? from : notes.madeFor,
  };
}
