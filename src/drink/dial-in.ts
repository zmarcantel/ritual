// What a coffee needs with one profile. "Dialed in" always means a grind and a dose for a coffee with a profile: the profile does the
// same every time, and coffees don't. So each pair is kept, and comes back with the profile. The guide's page on saving has the rules.

import { profileOf, type DrinkKind, type Drinks, type OwnProfile } from "../kitchen/drinks.ts";
import type { CoffeeRecipe, GrindKey, ProfileTitle, SavedRecipe, ShelfNotes } from "../kitchen/shelf-notes.ts";
import type { CoffeeId } from "../station/coffees.ts";

type Profile = NonNullable<CoffeeRecipe["profile"]>;
const titleOf = (profile: Profile | undefined): ProfileTitle | undefined => profile?.title ?? undefined;

/** A profile that nobody has chosen a temperature for brews at its first step's. */
export const asOwn = (profile: Profile): OwnProfile => {
  const temperature = profile.steps[0]?.temperature;
  return { profile, temperature: typeof temperature === "number" ? temperature : undefined };
};

/** What a coffee is brewed with in a drink. */
export function usedProfile(notes: ShelfNotes, drinks: Drinks, id: CoffeeId, kind: DrinkKind): OwnProfile | undefined {
  const own = notes.recipes[id]?.profile;
  return own ? asOwn(own) : profileOf(drinks, kind);
}

/** What its first values were found with. */
const mainTitle = ({ dialedWith, profile }: SavedRecipe) => dialedWith ?? titleOf(profile);
function isMain(main: SavedRecipe, title: ProfileTitle | undefined): boolean {
  const first = mainTitle(main);
  return title === undefined || first === undefined || first === title;
}

export function isDialedIn(notes: ShelfNotes, id: CoffeeId, title: ProfileTitle | undefined): boolean {
  const main = notes.recipes[id];
  if (!main) return false;
  return isMain(main, title) || (title !== undefined && notes.dialIns[id]?.[title] !== undefined);
}

/** How a coffee is made with a profile. One that it was never made with starts from what it needed with the first. */
export function dialIn(
  notes: ShelfNotes,
  id: CoffeeId,
  key: GrindKey,
  its: OwnProfile | undefined,
): CoffeeRecipe | undefined {
  const main = notes.recipes[id];
  if (!main) return undefined;
  const profile = its?.profile;
  const title = titleOf(profile);
  const { dose, targetYield, temperature } = main;
  const grind = notes.grinds[id]?.[key];
  if (isMain(main, title)) return { dose, targetYield, temperature, grind, profile };
  const other = title === undefined ? undefined : notes.dialIns[id]?.[title];
  if (!other) return { dose, targetYield, temperature: its?.temperature, grind, profile };
  const { grinds, ...rest } = other;
  return { ...rest, grind: grinds[key] ?? grind, profile };
}

/** `own` is the coffee's own profile from now on, and `dialedWith` what the values were found with. */
export function withDialIn(
  notes: ShelfNotes,
  id: CoffeeId,
  key: GrindKey,
  { dose, targetYield, temperature, grind }: Omit<CoffeeRecipe, "profile">,
  { own, dialedWith }: { readonly own: Profile | undefined; readonly dialedWith: ProfileTitle | undefined },
): ShelfNotes {
  const old = notes.recipes[id];
  const values = { dose, targetYield, temperature };
  const added = grind === undefined ? {} : { [key]: grind };
  if (!old || isMain(old, dialedWith) || dialedWith === undefined) {
    const main: SavedRecipe = { ...values, profile: own, dialedWith: dialedWith ?? (old && mainTitle(old)) };
    return {
      ...notes,
      recipes: { ...notes.recipes, [id]: main },
      grinds: grind === undefined ? notes.grinds : { ...notes.grinds, [id]: { ...notes.grinds[id], ...added } },
    };
  }
  const grinds = { ...notes.dialIns[id]?.[dialedWith]?.grinds, ...added };
  return {
    ...notes,
    recipes: { ...notes.recipes, [id]: { ...old, profile: own, dialedWith: mainTitle(old) } },
    dialIns: { ...notes.dialIns, [id]: { ...notes.dialIns[id], [dialedWith]: { ...values, grinds } } },
  };
}

/** Until 0.5, each coffee had a profile and no drink did. The usual coffee's becomes the drinks', and the coffees that have it follow. */
export function firstProfile(notes: ShelfNotes): Profile | undefined {
  const { usual, chosen, recipes } = notes;
  const [first] = [usual, chosen, ...(Object.keys(recipes) as CoffeeId[])].flatMap(
    (id) => (id && recipes[id]?.profile) || [],
  );
  return first;
}
export const followingDrinks = (notes: ShelfNotes, title: ProfileTitle | null | undefined): ShelfNotes => ({
  ...notes,
  recipes: Object.fromEntries(
    Object.entries(notes.recipes).map(([id, its]) => [
      id,
      its.profile?.title === title ? { ...its, profile: undefined, dialedWith: mainTitle(its) } : its,
    ]),
  ) as ShelfNotes["recipes"],
});
