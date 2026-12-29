// A style on top of what's saved. What comes out always stays within what Ritual allows.

import type { DrinkSettings } from "../kitchen/drinks.ts";
import { MILK_AMOUNTS, WATER_IN_DRINK } from "../kitchen/drinks.ts";
import { chosenMilk, MILK_TARGETS, type Milk, type Milks } from "../kitchen/milks.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Style, StyleKey, Tweak } from "../kitchen/tweaks.ts";
import { WATER_TEMPERATURES } from "../kitchen/teas.ts";
import { grams, milliliters } from "../kitchen/units.ts";
import { within, type Range } from "../components/range.ts";
import { DOSES, TEMPERATURES, YIELDS, yieldFor, type RecipeField } from "./recipe.ts";

/** How many times the dose is in the cup. */
export const RATIOS: Range = { min: 1, max: 6, step: 0.1 };

interface Limits extends Pick<Range, "min" | "max"> {
  readonly decimals: 0 | 1 | 3;
  readonly isPart: boolean;
}
const limits = ({ min, max }: Pick<Range, "min" | "max">, decimals: Limits["decimals"], isPart = false): Limits => ({
  min,
  max,
  decimals,
  isPart,
});
const LIMITS: Readonly<Record<StyleKey, Limits>> = {
  ratio: limits(RATIOS, 3),
  dose: limits(DOSES, 1),
  brewTemperature: limits(TEMPERATURES, 1),
  milkTemperature: limits(MILK_TARGETS, 0),
  milk: limits(MILK_AMOUNTS, 0, true),
  waterTemperature: limits(WATER_TEMPERATURES, 0),
  water: limits(WATER_IN_DRINK, 0, true),
};

/** Which part of a style changes it. */
export const STYLE_KEY_OF: Readonly<Partial<Record<RecipeField, StyleKey>>> = {
  dose: "dose",
  targetYield: "ratio",
  temperature: "brewTemperature",
};

/** Whether a change of it is a part of the whole, in percent. */
export const isInPercent = (key: StyleKey): boolean => LIMITS[key].isPart;

/** What becomes of a usual value. */
export function tweaked(key: StyleKey, usual: number, tweak: Tweak | undefined): number {
  if (!tweak) return usual;
  const { min, max, decimals, isPart } = LIMITS[key];
  const by = isPart ? (usual * tweak.value) / 100 : tweak.value;
  const value = tweak.type === "to" ? tweak.value : usual + by;
  return Number(Math.min(max, Math.max(min, value)).toFixed(decimals));
}

/** The tweak that makes `value` of a usual one. A tenth of a percent is finer than anybody's scale. */
export function tweakFor(key: StyleKey, type: Tweak["type"], usual: number, value: number): Tweak {
  if (type === "to") return { type, value };
  const by = LIMITS[key].isPart ? (value / usual - 1) * 100 : value - usual;
  return { type, value: Number(by.toFixed(1)) };
}

/** Its target only. The time follows it, because a milk's pace is for each degree. */
export const styledMilk = (milk: Milk, style: Style | undefined): Milk => ({
  ...milk,
  target: tweaked("milkTemperature", milk.target, style?.changes.milkTemperature),
});

/** How many times as long a milk is steamed. */
const longer = (milk: Milk, style: Style | undefined) =>
  (styledMilk(milk, style).target - milk.start) / (milk.target - milk.start);

export function styledSettings(saved: DrinkSettings, style: Style | undefined, milks: Milks): DrinkSettings {
  if (!style) return saved;
  const { milk, water, waterTemperature } = style.changes;
  const timeOf = ([id, rate]: [string, number]) => {
    const its = milks.all.find((each) => each.id === id) ?? chosenMilk(milks);
    return [id, rate * longer(its, style)];
  };
  return {
    ...saved,
    milk: grams(tweaked("milk", saved.milk, milk)),
    ownTimes: Object.fromEntries(Object.entries(saved.ownTimes).map(timeOf)),
    water: {
      ...saved.water,
      amount: milliliters(tweaked("water", saved.water.amount, water)),
      temperature: tweaked("waterTemperature", saved.water.temperature, waterTemperature),
    },
  };
}

/** The yield follows the dose, unless the style has a ratio. */
export function styledShot<T extends Pick<CoffeeRecipe, "dose" | "targetYield" | "temperature">>(
  recipe: T,
  style: Style | undefined,
): T {
  if (!style) return recipe;
  const { ratio, brewTemperature } = style.changes;
  const dose = tweaked("dose", recipe.dose, style.changes.dose);
  return {
    ...recipe,
    dose,
    targetYield: ratio ? within(YIELDS, dose * tweaked("ratio", 1, ratio)) : yieldFor(recipe, dose),
    temperature:
      recipe.temperature === undefined && brewTemperature?.type !== "to"
        ? undefined
        : tweaked("brewTemperature", recipe.temperature ?? 0, brewTemperature),
  };
}
