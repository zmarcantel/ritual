// A recipe for each favorite drink in the list that skins share, so that it can be made in another app too. The guide's page on
// sharing says what's in one, and what happens when another app changes it.

import { createContext, createEffect, createMemo, createSignal, onCleanup, untrack, useContext } from "solid-js";
import { aboutDrink, settingsOf, steamedFor, withDrink, type DrinkKind } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, withMilk } from "../kitchen/milks.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import { leastFor } from "../kitchen/steaming.ts";
import { milliliters } from "../kitchen/units.ts";
import type { Coffee } from "../station/coffees.ts";
import type { CommandResult } from "../station/command.ts";
import { makeOf } from "../station/grinder.ts";
import { atTemperature } from "../station/machine.ts";
import {
  isSameRecipe,
  isSameValue,
  type RecipeToShare,
  type RecipeValues,
  type SharedRecipe,
  type SharedRecipeId,
} from "../station/shared-recipes.ts";
import type { Station } from "../station/station.ts";
import type { ProfileStep } from "../../.decaid/rest.ts";
import type { Drink } from "./drink.ts";
import { usualSteamTime } from "./milk.ts";
import { createImporting, type Importing } from "./importing.ts";
import type { Shelf } from "./shelf.ts";

/** Changes come in bursts, from a dial or from choosing one coffee after the other. */
export const SHARE_AFTER_MS = 2_000;

export type SharedField =
  | "dose"
  | "grind"
  | "targetYield"
  | "temperature"
  | "profile"
  | "steamTime"
  | "steamFlow"
  | "steamTemperature"
  | "waterAmount"
  | "waterTemperature"
  | "waterFlow";
/** One value that isn't the same in both. `undefined` if that side has none. */
export interface SharedChange {
  readonly field: SharedField;
  readonly ritual: number | string | undefined;
  readonly other: number | string | undefined;
}
export type SharedSide = "ritual" | "other";
export interface ChangedDrink {
  readonly kind: DrinkKind;
  readonly coffee: Coffee;
  readonly changes: readonly SharedChange[];
}

export interface Sharing {
  /** The drink that's being made, if another app changed it. */
  readonly changed: ChangedDrink | undefined;
  /** What other apps have of their own. */
  readonly importing: Importing;
  /** Makes both have that side's. */
  use(changed: ChangedDrink, side: SharedSide): Promise<CommandResult>;
}

/** The same on every tablet, so that two of them don't make two recipes. */
const idFor = (kind: DrinkKind) => `ritual-${kind}` as SharedRecipeId;

export function createSharing(station: Station, kitchen: Kitchen, shelf: Shelf, drink: Drink): Sharing {
  const { drinks, milks, steamOptions, shared: notes } = kitchen;
  const [all, setAll] = createSignal<readonly SharedRecipe[]>([]);

  /** Without a style, because that's on top of any drink, and no other app knows it. */
  function valuesFor(kind: DrinkKind, coffee: Coffee): RecipeValues | undefined {
    const recipe = shelf.recipeFor(coffee.id, kind, undefined);
    if (!recipe) return undefined;
    const { dose, targetYield, grind, temperature, profile } = recipe;
    const { adds } = aboutDrink(drinks.now, kind);
    const { water } = settingsOf(drinks.now, kind);
    const milk = chosenMilk(milks.now);
    const { grinder } = shelf;
    return {
      coffee: { name: coffee.name, roaster: coffee.roaster, bagId: shelf.bagFor(coffee)?.id },
      grinder: grinder && { id: grinder.grinder.id, name: makeOf(grinder.grinder) },
      profile: profile && temperature !== undefined ? atTemperature(profile, temperature) : profile,
      dose,
      targetYield,
      grind,
      steam:
        adds === "milk"
          ? { temperature: milk.temperature, flow: milk.flow, seconds: usualSteamTime(kitchen, kind, milk) }
          : undefined,
      water: adds === "water" ? { temperature: water.temperature, flow: water.flow, volume: water.amount } : undefined,
    };
  }
  function toShare(kind: DrinkKind, coffee: Coffee): RecipeToShare | undefined {
    const values = valuesFor(kind, coffee);
    if (!values) return undefined;
    const { name, adds } = aboutDrink(drinks.now, kind);
    const milk =
      adds === "milk" ? { id: chosenMilk(milks.now).id, grams: settingsOf(drinks.now, kind).milk } : undefined;
    return { id: idFor(kind), name, values, ritual: { drink: kind, adds, milk, style: undefined } };
  }
  const favorites = createMemo(() =>
    station.store.all === undefined
      ? undefined
      : drinks.now.favorites.filter((kind) => aboutDrink(drinks.now, kind).hasCoffee),
  );
  /** Always with the coffee that's in use. */
  const wanted = createMemo((): readonly RecipeToShare[] => {
    const { chosen } = shelf;
    return (chosen && favorites()?.flatMap((kind) => toShare(kind, chosen) ?? [])) ?? [];
  });

  /** What another app changed, compared with what Ritual has for the coffee in it. */
  function changedIn(recipe: SharedRecipe | undefined, kind: DrinkKind): ChangedDrink | undefined {
    if (!recipe?.isChangedElsewhere) return undefined;
    const { values } = recipe;
    const its = values.coffee;
    const coffee = its
      ? shelf.all?.find(({ name, roaster }) => name === its.name && roaster === its.roaster)
      : shelf.chosen;
    // Of one that nobody has any more, there's nothing to keep.
    if (!coffee) return undefined;
    const { adds } = aboutDrink(drinks.now, kind);
    const changes = differences(valuesFor(kind, coffee), values, adds);
    return changes.length > 0 ? { kind, coffee, changes } : undefined;
  }
  const recipeOf = (kind: DrinkKind) => all().find(({ id }) => id === idFor(kind));
  const changed = createMemo(() => {
    const { kind } = drink;
    return favorites()?.includes(kind) ? changedIn(recipeOf(kind), kind) : undefined;
  });

  /** One after the other, or both would add the same recipe. */
  let last: Promise<unknown> = Promise.resolve();
  function share(): Promise<void> {
    const sharing = last.then(async () => {
      const found = await station.recipes.ask();
      if (!found) return;
      const { recipes, had } = untrack(() => ({ recipes: wanted(), had: notes.now.had }));
      let hasSaved = false;
      for (const recipe of recipes) {
        const kind = recipe.ritual.drink as DrinkKind;
        const old = found.find(({ id }) => id === recipe.id);
        if (old ? isSameRecipe(old, recipe) || untrack(() => changedIn(old, kind)) : had.includes(kind)) continue;
        const result = await station.recipes.save(recipe);
        if (result.type !== "done") {
          console.error(`The recipe for other apps wasn't saved:`, result);
          break;
        }
        hasSaved = true;
        notes.change((now) => (now.had.includes(kind) ? now : { ...now, had: [...now.had, kind] }));
      }
      setAll((hasSaved ? await station.recipes.ask() : undefined) ?? found);
    });
    last = sharing.catch(sayFailed);
    return sharing;
  }
  async function stopSharing(gone: readonly DrinkKind[]): Promise<void> {
    for (const kind of gone) {
      const result = await station.recipes.remove(idFor(kind));
      // It's tried again once Ritual is opened again.
      if (result.type !== "done") return console.error("A recipe for other apps wasn't removed:", result);
      notes.change((now) => ({ ...now, had: now.had.filter((other) => other !== kind) }));
    }
  }

  // By what Ritual remembers. If Decaid forgot all that, the list may be the only place that still has them.
  createEffect(
    () => {
      const now = favorites();
      const gone = now && notes.now.had.filter((kind) => !now.includes(kind));
      return gone?.length ? JSON.stringify(gone) : undefined;
    },
    (gone) => {
      if (gone) last = last.then(() => stopSharing(JSON.parse(gone) as DrinkKind[])).catch(sayFailed);
    },
  );
  /** Before that, nobody could say which ones were seen. */
  const isKnown = () => station.store.all !== undefined && shelf.all !== undefined;
  // Another app may have changed one meanwhile, so it's also looked at for each new drink.
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    () => JSON.stringify([isKnown(), wanted(), drink.stage === "setup"]),
    () => {
      clearTimeout(timer);
      if (untrack(isKnown)) timer = setTimeout(() => void share(), SHARE_AFTER_MS);
    },
  );
  const look = () => {
    if (document.visibilityState === "visible" && untrack(isKnown)) void share();
  };
  document.addEventListener("visibilitychange", look);
  onCleanup(() => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", look);
  });

  /** Each value goes to where Ritual keeps it. */
  function take({ kind, coffee, changes }: ChangedDrink, { profile, grind, ...values }: RecipeValues): void {
    const has = (field: SharedField) => changes.some((change) => change.field === field);
    const old = shelf.recipeFor(coffee.id, kind, undefined);
    const recipe: CoffeeRecipe = {
      dose: values.dose ?? old?.dose ?? shelf.current.dose,
      targetYield: values.targetYield ?? old?.targetYield ?? shelf.current.targetYield,
      grind: grind ?? old?.grind,
      temperature: profile?.steps[0]?.temperature ?? old?.temperature,
      profile: has("profile") ? profile : (old?.profile ?? profile),
    };
    shelf.saveRecipe(recipe, kind, { coffee: coffee.id });
    const { steam, water } = values;
    const milk = chosenMilk(milks.now);
    if (steam && has("steamTime")) {
      const settings = settingsOf(drinks.now, kind);
      const rate = steam.seconds / steamedFor(settings, leastFor(steamOptions.now, milk.density));
      drinks.change((now) => withDrink(now, kind, { ownTimes: { ...settings.ownTimes, [milk.id]: rate } }));
    }
    if (steam && (has("steamFlow") || has("steamTemperature"))) {
      milks.change((now) => withMilk(now, milk.id, { flow: steam.flow, temperature: steam.temperature }));
    }
    if (water && (has("waterAmount") || has("waterTemperature") || has("waterFlow"))) {
      const { volume, temperature, flow } = water;
      drinks.change((now) => withDrink(now, kind, { water: { amount: milliliters(volume), temperature, flow } }));
    }
    if (kind === drink.kind && coffee.id === shelf.chosen?.id) shelf.makeAgain();
  }

  return {
    importing: createImporting(station, kitchen, shelf, drink, all),
    get changed() {
      return changed();
    },
    async use(what, side) {
      const { mine, theirs } = untrack(() => ({ mine: toShare(what.kind, what.coffee), theirs: recipeOf(what.kind) }));
      if (side === "other" && theirs) untrack(() => take(what, theirs.values));
      // Solid applies what was just changed a moment later, so theirs is still what's known to be right.
      const values = side === "other" ? theirs?.values : mine?.values;
      const recipe = untrack(() => mine ?? toShare(what.kind, shelf.chosen ?? what.coffee));
      if (!recipe) return { type: "done" };
      const result = await station.recipes.save({ ...recipe, values: values ?? recipe.values });
      if (result.type === "done") await share();
      return result;
    },
  };
}

function differences(
  ritual: RecipeValues | undefined,
  other: RecipeValues,
  adds: "milk" | "water" | undefined,
): readonly SharedChange[] {
  const isSameGrinder = !ritual?.grinder || !other.grinder || ritual.grinder.id === other.grinder.id;
  const steam = adds === "milk";
  const water = adds === "water";
  const pairs: readonly (SharedChange | false)[] = [
    // A title can stay while its steps change.
    !isSameValue(ritual?.profile?.steps.map(withoutHeat), other.profile?.steps.map(withoutHeat)) && {
      field: "profile",
      ritual: ritual?.profile?.title,
      other: other.profile?.title,
    },
    { field: "dose", ritual: ritual?.dose, other: other.dose },
    // On another grinder it's another number for the same.
    isSameGrinder && { field: "grind", ritual: ritual?.grind, other: other.grind },
    { field: "targetYield", ritual: ritual?.targetYield, other: other.targetYield },
    {
      field: "temperature",
      ritual: ritual?.profile?.steps[0]?.temperature,
      other: other.profile?.steps[0]?.temperature,
    },
    steam && { field: "steamTime", ritual: ritual?.steam?.seconds, other: other.steam?.seconds },
    steam && { field: "steamFlow", ritual: ritual?.steam?.flow, other: other.steam?.flow },
    steam && { field: "steamTemperature", ritual: ritual?.steam?.temperature, other: other.steam?.temperature },
    water && { field: "waterAmount", ritual: ritual?.water?.volume, other: other.water?.volume },
    water && { field: "waterTemperature", ritual: ritual?.water?.temperature, other: other.water?.temperature },
    water && { field: "waterFlow", ritual: ritual?.water?.flow, other: other.water?.flow },
  ];
  return pairs.filter(
    (pair): pair is SharedChange =>
      // What the other app doesn't say, it hasn't changed.
      pair !== false && pair.other !== undefined && (pair.field === "profile" || !isSameValue(pair.ritual, pair.other)),
  );
}

/** The temperature is a value of its own, and it moves all steps by as much. */
function withoutHeat(step: ProfileStep, _: number, steps: readonly ProfileStep[]) {
  const { name: _name, temperature, ...rest } = step;
  return { ...rest, warmer: temperature - (steps[0]?.temperature ?? temperature) };
}

export const SharingContext = createContext<Sharing>();
export const useSharing = (): Sharing => useContext(SharingContext);

/** One that failed doesn't hold up the next. */
const sayFailed = (error: unknown) => console.error("Sharing recipes failed:", error);
