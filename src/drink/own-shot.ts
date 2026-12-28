// A drink's own shot, such as a lungo's, on top of how its coffee is made. The guide's page on drinks has the order.

import { within } from "../components/range.ts";
import type { OwnShot } from "../kitchen/drinks.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import { YIELDS } from "./recipe.ts";

/** Everything but the grind, which means nothing without its grinder. */
type Shot = Omit<CoffeeRecipe, "grind">;

/** The coffee's recipe, with each value of `own` in the place of the coffee's. */
export function withOwnShot<T extends Shot>(recipe: T, own: OwnShot): T {
  const dose = own.dose ?? recipe.dose;
  const isSameRatio = own.dose === undefined && own.ratio === undefined;
  return {
    ...recipe,
    dose,
    targetYield: isSameRatio
      ? recipe.targetYield
      : within(YIELDS, dose * (own.ratio ?? recipe.targetYield / recipe.dose)),
    // Another profile's own temperature fits it better than one that was set for the coffee's.
    temperature: own.temperature ?? (own.profile ? own.profile.temperature : recipe.temperature),
    profile: own.profile?.profile ?? recipe.profile,
  };
}

/** What `made` has that isn't in `recipe`, so that the rest still follows the coffee and the drink. */
export function differenceFrom(recipe: Shot, made: Shot): OwnShot {
  const usualYield = within(YIELDS, made.dose * (recipe.targetYield / recipe.dose));
  const hasOtherProfile = made.profile !== undefined && made.profile.title !== recipe.profile?.title;
  return {
    dose: made.dose === recipe.dose ? undefined : made.dose,
    ratio: made.targetYield === usualYield ? undefined : made.targetYield / made.dose,
    temperature: made.temperature === recipe.temperature ? undefined : made.temperature,
    profile: hasOtherProfile ? { profile: made.profile, temperature: made.temperature } : undefined,
  };
}

/** `over` counts where both have a value. */
export const mergedShot = (under: OwnShot, over: OwnShot | undefined): OwnShot => ({
  dose: over?.dose ?? under.dose,
  ratio: over?.ratio ?? under.ratio,
  // A temperature that was meant for the other profile doesn't come along with this one.
  temperature: over?.temperature ?? (over?.profile ? undefined : under.temperature),
  profile: over?.profile ?? under.profile,
});
