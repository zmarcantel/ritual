// Recipes that somebody made in another app. Ritual has drinks and coffees instead, so one becomes how its coffee is made in a drink.

import { createMemo, flush, untrack } from "solid-js";
import { aboutDrink, allDrinks, hasOwnShot, settingsOf, type DrinkKind } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { CommandResult } from "../station/command.ts";
import type { RecipeValues, SharedRecipe, SharedRecipeId } from "../station/shared-recipes.ts";
import type { Station } from "../station/station.ts";
import type { Drink } from "./drink.ts";
import type { Shelf } from "./shelf.ts";

type CoffeeNames = Pick<NonNullable<RecipeValues["coffee"]>, "name" | "roaster">;

/** One that Ritual can take over. */
export interface OtherRecipe {
  readonly id: SharedRecipeId;
  readonly name: string;
  readonly coffee: CoffeeNames;
  readonly recipe: CoffeeRecipe;
  /** If its name says so. The other apps don't have to say what drink it is. */
  readonly drink: DrinkKind | undefined;
}
export interface Picked {
  readonly from: OtherRecipe;
  readonly drink: DrinkKind;
}

export interface Importing {
  /** The last saved first. */
  readonly recipes: readonly OtherRecipe[];
  /** Whether some are there that nobody has been asked about. */
  readonly isNew: boolean;
  /** Not again for these. They can still be found in the settings. */
  notNow(): void;
  /** How the coffee is made in that drink now, if Ritual knows it. */
  before(picked: Picked): CoffeeRecipe | undefined;
  /** The same for two that can't both be, because their coffee has one recipe for all drinks without a shot of their own. */
  placeOf(picked: Picked): string;
  add(picked: readonly Picked[]): Promise<CommandResult>;
}

const isSameCoffee = (a: CoffeeNames, b: CoffeeNames) => a.name === b.name && a.roaster === b.roaster;
/** What an espresso usually is, for a coffee that only comes with a longer or shorter drink. */
const USUAL_RATIO = 2;

export function createImporting(
  station: Station,
  kitchen: Kitchen,
  shelf: Shelf,
  drink: Drink,
  all: () => readonly SharedRecipe[],
): Importing {
  const { drinks, shared: notes } = kitchen;

  /** The longest name that's in it, so that "Iced Long Black" isn't taken for a Black. */
  function drinkIn(name: string): DrinkKind | undefined {
    const text = name.toLowerCase();
    return allDrinks(drinks.now)
      .map((kind) => ({ kind, about: aboutDrink(drinks.now, kind) }))
      .filter(({ about }) => about.hasCoffee && text.includes(about.name.toLowerCase()))
      .sort((a, b) => b.about.name.length - a.about.name.length)[0]?.kind;
  }
  function toOther({ id, name, values }: SharedRecipe): OtherRecipe | undefined {
    const { coffee, dose, targetYield, grind, grinder, profile } = values;
    // There's nowhere to keep one without them.
    if (!coffee || dose === undefined || targetYield === undefined) return undefined;
    const used = shelf.grinder?.grinder.id;
    const isSameGrinder = !grinder || !used || grinder.id === used;
    return {
      id,
      name,
      coffee: { name: coffee.name, roaster: coffee.roaster },
      recipe: {
        dose,
        targetYield,
        // On another grinder it's another number for the same.
        grind: isSameGrinder ? grind : undefined,
        temperature: profile?.steps[0]?.temperature,
        profile,
      },
      drink: drinkIn(name),
    };
  }
  const recipes = createMemo(() =>
    all()
      .filter(({ ritual }) => ritual === undefined)
      .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
      .flatMap((recipe) => toOther(recipe) ?? []),
  );
  const coffeeOf = (names: CoffeeNames) => shelf.all?.find((coffee) => isSameCoffee(coffee, names));
  const hasOwn = (kind: DrinkKind) => hasOwnShot(settingsOf(drinks.now, kind).shot);
  const before = ({ from, drink: kind }: Picked) => {
    const coffee = coffeeOf(from.coffee);
    return coffee && shelf.recipeFor(coffee.id, kind, undefined);
  };

  async function addOne({ from, drink: kind }: Picked): Promise<CommandResult> {
    const { recipe, coffee } = from;
    const old = untrack(() => before({ from, drink: kind }));
    const known = untrack(() => coffeeOf(coffee));
    const added = known ? { type: "added" as const, id: known.id } : await station.coffees.add(coffee);
    if (added.type !== "added") return added;
    const { id } = added;
    const whole: CoffeeRecipe = {
      ...recipe,
      grind: recipe.grind ?? old?.grind,
      temperature: recipe.temperature ?? old?.temperature,
      profile: recipe.profile ?? old?.profile,
    };
    if (!old && untrack(() => hasOwn(kind))) {
      // Otherwise a lungo would be how the coffee is made in every other drink too.
      shelf.saveRecipe({ ...whole, targetYield: whole.dose * USUAL_RATIO }, "espresso", { coffee: id });
      // Solid applies that a moment later, and what's next lies on top of it.
      flush();
    }
    shelf.saveRecipe(whole, kind, { coffee: id });
    if (untrack(() => kind === drink.kind && id === shelf.chosen?.id)) shelf.makeAgain();
    return { type: "done" };
  }
  const notNow = () => {
    const ids = untrack(recipes).map(({ id }) => id);
    notes.change((now) => ({ ...now, seen: [...new Set([...now.seen, ...ids])] }));
  };

  return {
    get recipes() {
      return recipes();
    },
    get isNew() {
      return recipes().some(({ id }) => !notes.now.seen.includes(id));
    },
    notNow,
    before,
    placeOf: ({ from, drink: kind }) =>
      JSON.stringify([from.coffee.name, from.coffee.roaster, hasOwn(kind) ? kind : null]),
    async add(picked) {
      for (const each of picked) {
        const result = await addOne(each);
        // What was added so far stays, and adding it again changes nothing.
        if (result.type !== "done") return result;
        flush();
      }
      notNow();
      return { type: "done" };
    },
  };
}
