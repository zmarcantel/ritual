// What's different from what's saved, where each value comes from, and saving it there. The guide's page on saving has the rules.

import { createContext, createEffect, createMemo, createSignal, flush, untrack, useContext } from "solid-js";
import {
  chocolateFor,
  hasOwnShot,
  madeLike,
  settingsOf,
  withDrink,
  withoutDrink,
  type DrinkSettings,
  type DrinkKind,
  type NewDrink,
  type OwnDrink,
} from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, MILK_TARGETS, paceOf, secondsPerGram, withMilk } from "../kitchen/milks.ts";
import { withDrinkOf, withoutDrinkOf } from "../kitchen/shelf-notes.ts";
import { leastFor } from "../kitchen/steaming.ts";
import {
  styleOf,
  withoutStyle,
  withStyle,
  type Style,
  type StyleChanges,
  type StyleKey,
  type Tweak,
} from "../kitchen/tweaks.ts";
import { within } from "../components/range.ts";
import { grams, milliliters } from "../kitchen/units.ts";
import type { Recipe } from "../station/machine-messages.ts";
import type { Drink } from "./drink.ts";
import { mergedShot } from "./own-shot.ts";
import { FIELDS as RECIPE_FIELDS, type RecipeField } from "./recipe.ts";
import { STYLE_KEY_OF, tweakFor } from "./styled.ts";
import type { RecipeChange, Tasting } from "./tasting.ts";

/** Each value comes from one of these, and goes back there. */
export type Source =
  | { readonly type: "coffee" }
  /** A drink with its own shot, such as a lungo, has a recipe of its own for each coffee. */
  | { readonly type: "coffeeInDrink" }
  | { readonly type: "drink" }
  | { readonly type: "milk" }
  | { readonly type: "pitcher" }
  | StyleSource;
/** `now` is what the style would have from then on. */
interface StyleSource {
  readonly type: "style";
  readonly style: Pick<Style, "id" | "name">;
  readonly key: StyleKey;
  readonly now: Tweak;
}

/** In the order in which a drink is made, which is how they're listed. */
const KEYS = [
  "profile",
  "dose",
  "grind",
  "targetYield",
  "temperature",
  "chocolate",
  "milk",
  "milkTemperature",
  "steamTime",
  "steamFlow",
  "steamTemperature",
  "leastMilk",
  "waterAmount",
  "waterTemperature",
  "waterFlow",
] as const;
export type ChangeKey = (typeof KEYS)[number];

export interface Change {
  readonly key: ChangeKey;
  readonly from: number | string | undefined;
  readonly to: number | string;
  readonly source: Source;
}
export interface UnsavedRow extends Change {
  readonly isSaved: boolean;
}

/** What somebody who has tasted it may want to be different. How the steam is made is on the Milk step. */
export type EditKey = Extract<
  ChangeKey,
  RecipeField | "chocolate" | "milk" | "milkTemperature" | "waterAmount" | "waterTemperature"
>;
/** Everything of the drink that was just made, to change it for good. */
export interface Editable {
  readonly key: EditKey;
  readonly saved: number | string | undefined;
  /** What the drink had. */
  readonly now: number | string | undefined;
  readonly source: Source;
}
export type Edits = { readonly [Key in EditKey]?: Editable["now"] };

export interface Unsaved {
  /** What isn't saved, and what was since the drink was done. */
  readonly rows: readonly UnsavedRow[];
  /** How many of them aren't saved. */
  readonly count: number;
  /** For a dial: what the value was, and whether it isn't saved. `shown` turns it into what the dial has. */
  about(
    key: ChangeKey,
    shown?: (value: number) => number,
  ): { readonly was: number | undefined; readonly isUnsaved: boolean };
  save(keys: readonly ChangeKey[]): void;
  /** Empty if there's nowhere to save anything, such as for an espresso without a coffee. */
  readonly editable: readonly Editable[];
  /** Saves all of these at once, whether the drink was made like that or not. The next one begins with them. */
  saveEdits(edits: Edits): void;
  /** What a new style could have of these. `undefined` if that's nothing, or if there's a style on already. */
  asStyle(keys: readonly ChangeKey[]): StyleChanges | undefined;
  /** Adds a style that was made of these, and turns it on. */
  saveAsStyle(keys: readonly ChangeKey[], style: Style): void;
  /** This drink with these changes, as a new one. `undefined` if none of them is the drink's own: the coffee keeps the rest. */
  asDrink(keys: readonly ChangeKey[]): NewDrink | undefined;
  /** Adds a drink that was made of these. It's the one that was just made, and the old one stays as it was. */
  saveAsDrink(keys: readonly ChangeKey[], made: OwnDrink): void;
  /** Takes back the last save. */
  readonly undo: (() => void) | undefined;
}

const DRINK: Source = { type: "drink" };
const MILK: Source = { type: "milk" };

export function createUnsaved(kitchen: Kitchen, drink: Drink, tasting: Tasting): Unsaved {
  const { drinks, milks, steamOptions, drinkStyles } = kitchen;
  const { turned } = drink;

  /** What a value is without any style, which "5° more" is compared with. */
  function usualOf(key: StyleKey): number | undefined {
    const { milk, water } = settingsOf(drinks.now, drink.kind);
    switch (key) {
      case "ratio":
        return undefined;
      case "dose":
        return tasting.usual?.dose;
      case "brewTemperature":
        return tasting.usual?.temperature;
      case "milkTemperature":
        return chosenMilk(milks.now).target;
      case "milk":
        return milk;
      case "waterTemperature":
        return water.temperature;
      case "water":
        return water.amount;
    }
  }
  function tweakOf(key: StyleKey, type: Tweak["type"], value: number): Tweak | undefined {
    // The dial has the yield, and a style the ratio.
    if (key === "ratio") return { type: "to", value: value / (tasting.dose ?? drink.recipe.dose) };
    const usual = usualOf(key);
    return usual === undefined ? undefined : tweakFor(key, type, usual, value);
  }
  /** Whatever a style changes goes back to the style, and stays an amount if it was one. */
  function inStyle(style: Style | undefined, key: StyleKey, to: number | string): StyleSource | undefined {
    const old = style?.changes[key];
    const now = old && typeof to === "number" ? tweakOf(key, old.type, to) : undefined;
    return style && now ? { type: "style", style, key, now } : undefined;
  }
  /** How hot the milk gets in the time that somebody turned. */
  function targetNow(): number {
    const { milkUsed, milk, saved } = turned;
    const { target, start, id } = milkUsed;
    if (milk.rate === undefined || drink.milk.usualTime === drink.milk.savedTime) return target;
    const usual = saved.ownTimes[id] ?? secondsPerGram(milkUsed);
    return within(MILK_TARGETS, start + (target - start) * (milk.rate / usual));
  }

  function sourceOfShot(field: RecipeChange["field"], to: number | string | undefined): Source {
    const key = field === "profile" ? undefined : STYLE_KEY_OF[field];
    const styles = key && to !== undefined ? inStyle(tasting.shotStyle, key, to) : undefined;
    // A drink's own ratio is for every coffee, so what's saved for one of them doesn't change that.
    const { shot } = settingsOf(drinks.now, tasting.shotFor);
    return styles ?? { type: hasOwnShot(shot) ? "coffeeInDrink" : "coffee" };
  }
  const ofShot = createMemo((): readonly Change[] =>
    tasting.changes.map(({ field, from, to }) => ({ key: field, from, to, source: sourceOfShot(field, to) })),
  );
  const ofRest = createMemo((): readonly Change[] => {
    const { adds, hasCoffee } = drink.about;
    const { style, saved } = turned;
    const { milk, water } = turned.settings;
    const list: Change[] = [];
    const add = (key: ChangeKey, from: number, to: number, source: Source) => {
      if (from !== to) list.push({ key, from, to, source });
    };
    if (!hasCoffee) add("chocolate", chocolateFor(milk, drinks.now.chocolate), drink.chocolate, DRINK);
    if (adds === "milk") {
      const { milk: step } = drink;
      const its = chosenMilk(milks.now);
      const { density, flow, temperature } = its;
      add("milk", saved.milk, milk, inStyle(style, "milk", milk) ?? DRINK);
      const target = targetNow();
      const styles = inStyle(style, "milkTemperature", target);
      if (styles) add("milkTemperature", turned.milkUsed.target, target, styles);
      else add("steamTime", step.savedTime, step.usualTime, step.hasOwnTime ? DRINK : MILK);
      add("steamFlow", flow, turned.milkUsed.flow, MILK);
      add("steamTemperature", temperature, turned.milkUsed.temperature, MILK);
      add("leastMilk", leastFor(steamOptions.now, density), step.least, { type: "pitcher" });
    }
    if (adds === "water") {
      add("waterAmount", saved.water.amount, water.amount, inStyle(style, "water", water.amount) ?? DRINK);
      add(
        "waterTemperature",
        saved.water.temperature,
        water.temperature,
        inStyle(style, "waterTemperature", water.temperature) ?? DRINK,
      );
      add("waterFlow", saved.water.flow, water.flow, DRINK);
    }
    return list;
  });
  const open = createMemo(() => [...ofShot(), ...ofRest()]);

  /** With a time of its own, how hot the milk gets in that. Otherwise as hot as the milk, or its style, says. */
  function milkTarget(): number {
    const { milkUsed, saved, style } = turned;
    const { id, target, start } = milkUsed;
    const own = saved.ownTimes[id];
    if (own === undefined || style?.changes.milkTemperature) return target;
    return Math.round(within(MILK_TARGETS, start + (target - start) * (own / secondsPerGram(milkUsed))));
  }
  const editable = createMemo((): readonly Editable[] => {
    const { adds, hasCoffee } = drink.about;
    const { style, saved, milkUsed } = turned;
    const { milk, water } = turned.settings;
    const list = hasCoffee
      ? tasting.values.map(({ field, from, to }): Editable => ({
          key: field,
          saved: from,
          now: to,
          source: sourceOfShot(field, to),
        }))
      : [];
    const add = (key: EditKey, saved: number, now: number, source: Source) => list.push({ key, saved, now, source });
    if (!hasCoffee) add("chocolate", chocolateFor(saved.milk, drinks.now.chocolate), drink.chocolate, DRINK);
    if (adds === "milk") {
      const target = milkTarget();
      const its = saved.ownTimes[milkUsed.id] === undefined ? MILK : DRINK;
      add("milk", saved.milk, milk, inStyle(style, "milk", milk) ?? DRINK);
      add("milkTemperature", target, target, inStyle(style, "milkTemperature", target) ?? its);
    }
    if (adds === "water") {
      const { amount, temperature } = water;
      add("waterAmount", saved.water.amount, amount, inStyle(style, "water", amount) ?? DRINK);
      const its = inStyle(style, "waterTemperature", temperature) ?? DRINK;
      add("waterTemperature", saved.water.temperature, temperature, its);
    }
    return list.sort((a, b) => KEYS.indexOf(a.key) - KEYS.indexOf(b.key));
  });

  const [saved, setSaved] = createSignal<readonly Change[]>([]);
  const [undo, setUndo] = createSignal<() => void>();
  const isDone = createMemo(() => drink.stage === "done");
  createEffect(isDone, (done) => {
    if (done) return;
    setSaved([]);
    setUndo(undefined);
  });
  const rows = createMemo((): readonly UnsavedRow[] => {
    const now = open();
    const isOpen = (key: ChangeKey) => now.some((change) => change.key === key);
    return [
      ...now.map((change) => ({ ...change, isSaved: false })),
      ...saved()
        .filter(({ key }) => !isOpen(key))
        .map((change) => ({ ...change, isSaved: true })),
    ].sort((a, b) => KEYS.indexOf(a.key) - KEYS.indexOf(b.key));
  });

  /** Changes what the drink has, and gives back how to undo that. */
  function saveDrink(part: Partial<DrinkSettings>): () => void {
    const { kind } = drink;
    const before = settingsOf(drinks.now, kind);
    const old = Object.fromEntries(Object.keys(part).map((key) => [key, before[key as keyof DrinkSettings]]));
    drinks.change((now) => withDrink(now, kind, part));
    return () => drinks.change((now) => withDrink(now, kind, old));
  }
  const saveWater = (part: Partial<DrinkSettings["water"]>) => {
    const { kind } = drink;
    const { water } = settingsOf(drinks.now, kind);
    const change = (next: Partial<DrinkSettings["water"]>) =>
      drinks.change((now) => withDrink(now, kind, { water: { ...settingsOf(now, kind).water, ...next } }));
    change(part);
    const old = Object.fromEntries(Object.keys(part).map((key) => [key, water[key as keyof typeof water]]));
    return () => change(old);
  };
  function saveMilk(part: Parameters<typeof withMilk>[2]): () => void {
    const its = chosenMilk(milks.now);
    const old = Object.fromEntries(Object.keys(part).map((key) => [key, its[key as keyof typeof its]]));
    milks.change((now) => withMilk(now, its.id, part));
    return () => milks.change((now) => withMilk(now, its.id, old));
  }
  function saveTime(): () => void {
    const { rate } = turned.milk;
    if (rate === undefined) return () => undefined;
    const its = chosenMilk(milks.now);
    const { [its.id]: own, ...others } = settingsOf(drinks.now, drink.kind).ownTimes;
    if (drink.milk.hasOwnTime) return saveDrink({ ownTimes: { ...others, [its.id]: rate } });
    const backs = [saveMilk({ pace: paceOf(rate, its) })];
    // It's everybody's from now on.
    if (own !== undefined) backs.push(saveDrink({ ownTimes: others }));
    return () => backs.forEach((back) => back());
  }
  function saveInStyle({ style, key, now }: StyleSource): () => void {
    const old = styleOf(drinkStyles.now, style.id)?.changes[key];
    const change = (tweak: Tweak | undefined) =>
      drinkStyles.change((all) => {
        const its = styleOf(all, style.id);
        return its ? withStyle(all, { ...its, changes: { ...its.changes, [key]: tweak } }) : all;
      });
    change(now);
    return () => change(old);
  }
  function saveTarget(target: number): () => void {
    const styles = inStyle(turned.style, "milkTemperature", target);
    if (styles) return saveInStyle(styles);
    const its = chosenMilk(milks.now);
    const { ownTimes } = settingsOf(drinks.now, drink.kind);
    if (ownTimes[its.id] === undefined) return saveMilk({ target });
    return saveDrink({ ownTimes: { ...ownTimes, [its.id]: secondsPerGram({ ...its, target }) } });
  }
  /** What was turned goes back to where each comes from. */
  function saveOpen(changes: readonly Change[]): (() => void)[] {
    const fields: RecipeChange["field"][] = [];
    const backs = changes.flatMap(({ key, source }) => {
      if (source.type === "style") return [saveInStyle(source)];
      if (key === "milkTemperature") return [];
      if (!isOfShot(key)) return [saveOne(key)];
      fields.push(key);
      return [];
    });
    // Together, because the yield depends on the dose.
    if (fields.length > 0) backs.push(tasting.saveRecipe(fields));
    return backs;
  }
  function saveEdits(edits: Edits): void {
    const before = editable();
    const numberIn = (key: EditKey) => (typeof edits[key] === "number" ? edits[key] : undefined);
    const target = before.find(({ key }) => key === "milkTemperature");
    // Turned first, as if the drink had been made like that. Then it's saved like anything else.
    const made = Object.fromEntries(before.map(({ key, now }) => [key, now])) as Edits;
    const isOther = (key: RecipeField) => edits[key] !== undefined && edits[key] !== made[key];
    // The yield would follow another dose, unless it's said as well.
    const fields = RECIPE_FIELDS.filter((key) => isOther(key) || (key === "targetYield" && isOther("dose")));
    const backs: (() => void)[] = [];
    if (fields.length > 0) {
      const wanted = shotIn({ ...made, ...edits }, fields);
      backs.push(tasting.wish(wanted));
      // The machine still has what the shot was made with.
      drink.recipe.change(wanted);
      backs.push(() => drink.recipe.change(shotIn(made, fields)));
    }
    const { settings } = turned;
    const milk = numberIn("milk");
    if (milk !== undefined) turned.turnDrink({ milk: grams(milk) });
    const chocolate = numberIn("chocolate");
    if (chocolate !== undefined) turned.turnDrink({ chocolate: chocolate / (milk ?? settings.milk) });
    const amount = numberIn("waterAmount");
    if (amount !== undefined) turned.turnDrink({ water: { amount: milliliters(amount) } });
    const temperature = numberIn("waterTemperature");
    if (temperature !== undefined) turned.turnDrink({ water: { temperature } });
    // Solid would only apply that a moment later, and what's open depends on it.
    flush();
    const done = open().filter(({ key }) => key in edits && key !== "milkTemperature");
    backs.push(...saveOpen(done));
    const hotter = numberIn("milkTemperature");
    if (target && hotter !== undefined && hotter !== target.saved) {
      const source = inStyle(turned.style, "milkTemperature", hotter) ?? target.source;
      backs.push(saveTarget(hotter));
      done.push({ key: "milkTemperature", from: target.saved, to: hotter, source });
    }
    if (backs.length > 0) remember(done, backs);
  }
  function remember(done: readonly Change[], backs: readonly (() => void)[]): void {
    const keys = done.map(({ key }) => key);
    setSaved((now) => [...now.filter(({ key }) => !keys.includes(key)), ...done]);
    // Setting a signal to a function would call it.
    setUndo(() => () => {
      for (const back of backs) back();
      setSaved((now) => now.filter((change) => !done.includes(change)));
      setUndo(undefined);
    });
  }
  /** Which of these a new style can have, and as what. Milk is an amount, so that it fits every drink and every milk. */
  function forStyle(keys: readonly ChangeKey[]): readonly { change: Change; key: StyleKey; now: Tweak }[] {
    if (turned.style || tasting.shotStyle) return [];
    return open().flatMap((change) => {
      const key = keys.includes(change.key) ? AS_STYLE[change.key] : undefined;
      if (key === undefined || typeof change.to !== "number") return [];
      const isMilk = key === "milk" || key === "milkTemperature";
      const now = tweakOf(key, isMilk ? "by" : "to", key === "milkTemperature" ? targetNow() : change.to);
      return now && (now.type === "to" || now.value !== 0) ? [{ change, key, now }] : [];
    });
  }
  /** Which of these belong to the drink. The chocolate is the same in every drink, and every coffee needs its own grind. */
  const forDrink = (keys: readonly ChangeKey[]): readonly Change[] =>
    open().filter(({ key, source }) => {
      if (!keys.includes(key) || key === "chocolate" || key === "grind") return false;
      return source.type === "drink" || (source.type === "coffeeInDrink" && tasting.shotFor === drink.kind);
    });
  function newDrink(keys: readonly ChangeKey[]): NewDrink | undefined {
    const changes = forDrink(keys);
    if (changes.length === 0) return undefined;
    const has = (key: ChangeKey) => changes.some((change) => change.key === key);
    const its = settingsOf(drinks.now, drink.kind);
    const { milk, water } = turned.settings;
    const { rate } = turned.milk;
    const fields = changes.map(({ key }) => key).filter(isOfShot);
    const { profile, ...shot } = fields.length > 0 ? mergedShot(its.shot, tasting.asOwnShot(fields)) : its.shot;
    return {
      like: madeLike(drinks.now, drink.kind),
      milk: has("milk") ? milk : its.milk,
      water: {
        amount: has("waterAmount") ? water.amount : its.water.amount,
        temperature: has("waterTemperature") ? water.temperature : its.water.temperature,
        flow: has("waterFlow") ? water.flow : its.water.flow,
      },
      ownTimes:
        has("steamTime") && rate !== undefined ? { ...its.ownTimes, [chosenMilk(milks.now).id]: rate } : its.ownTimes,
      shot,
      profile: profile ?? its.profile,
    };
  }
  function saveOne(key: Exclude<ChangeKey, RecipeChange["field"] | "milkTemperature">): () => void {
    const { settings, milkUsed, leastMilk } = turned;
    switch (key) {
      case "chocolate": {
        const { chocolate: before } = drinks.now;
        const { chocolate = before } = turned.drink;
        drinks.change((now) => ({ ...now, chocolate }));
        return () => drinks.change((now) => ({ ...now, chocolate: before }));
      }
      case "milk":
        return saveDrink({ milk: settings.milk });
      case "steamTime":
        return saveTime();
      case "steamFlow":
        return saveMilk({ flow: milkUsed.flow });
      case "steamTemperature":
        return saveMilk({ temperature: milkUsed.temperature });
      case "leastMilk": {
        const { leastMilk: before } = steamOptions.now;
        steamOptions.change((now) => ({ ...now, leastMilk: leastMilk ?? before }));
        return () => steamOptions.change((now) => ({ ...now, leastMilk: before }));
      }
      case "waterAmount":
        return saveWater({ amount: settings.water.amount });
      case "waterTemperature":
        return saveWater({ temperature: settings.water.temperature });
      case "waterFlow":
        return saveWater({ flow: settings.water.flow });
    }
  }

  return {
    get rows() {
      return rows();
    },
    get count() {
      return open().length;
    },
    about(key, shown = (value) => value) {
      const now = open();
      const from = now.find((change) => change.key === key)?.from;
      // A time that was turned under a style is saved as a temperature.
      if (key === "steamTime" && now.some((change) => change.key === "milkTemperature")) {
        return { was: shown(drink.milk.savedTime), isUnsaved: true };
      }
      return { was: typeof from === "number" ? shown(from) : undefined, isUnsaved: from !== undefined };
    },
    save: (keys) =>
      untrack(() => {
        const chosen = open().filter(({ key }) => keys.includes(key));
        const backs = saveOpen(chosen);
        if (backs.length > 0) remember(chosen, backs);
      }),
    get editable() {
      return editable();
    },
    saveEdits: (edits) => untrack(() => saveEdits(edits)),
    asStyle(keys) {
      const found = forStyle(keys);
      return found.length > 0 ? Object.fromEntries(found.map(({ key, now }) => [key, now])) : undefined;
    },
    asDrink: newDrink,
    saveAsDrink: (keys, made) =>
      untrack(() => {
        const { kind: before } = drink;
        const wasFor = tasting.shotFor;
        const done = forDrink(keys);
        const shot = tasting.asOwnShot(done.map(({ key }) => key).filter(isOfShot));
        const makeIt = (to: DrinkKind) => {
          turned.passTo(to);
          if (wasFor === before) tasting.makeItFor(to);
          drinks.change((now) => ({ ...now, chosen: to }));
        };
        kitchen.shelf.change((now) => withDrinkOf(now, before, made.id, shot));
        drinks.change((now) => ({ ...now, own: [...now.own, made] }));
        makeIt(made.id);
        const back = () => {
          makeIt(before);
          kitchen.shelf.change((now) => withoutDrinkOf(now, before, made.id));
          drinks.change((now) => withoutDrink(now, made.id));
        };
        remember(done, [back]);
      }),
    saveAsStyle: (keys, style) =>
      untrack(() => {
        // Somebody may have left one of them out after all, and that's still unsaved.
        const done = forStyle(keys).flatMap(({ change, key }) => {
          const now = style.changes[key];
          return now ? [{ ...change, source: { type: "style", style, key, now } as const }] : [];
        });
        drinkStyles.change((all) => ({ ...withStyle(all, style), chosen: style.id }));
        tasting.restyle(style.id);
        const back = () => {
          drinkStyles.change((all) => withoutStyle(all, style.id));
          tasting.restyle(undefined);
        };
        remember(done, [back]);
      }),
    get undo() {
      return undo();
    },
  };
}

/** What a style can change, by what a drink calls it. */
const AS_STYLE: Readonly<Partial<Record<ChangeKey, StyleKey>>> = {
  ...STYLE_KEY_OF,
  milk: "milk",
  steamTime: "milkTemperature",
  waterAmount: "water",
  waterTemperature: "waterTemperature",
};

/** Those that have a value, as the machine takes them. */
const shotIn = (from: Edits, fields: readonly RecipeField[]): Partial<Recipe> =>
  Object.fromEntries(fields.flatMap((key) => (from[key] === undefined ? [] : [[key, from[key]]])));

const OF_SHOT: readonly ChangeKey[] = ["profile", "dose", "grind", "targetYield", "temperature"];
const isOfShot = (key: ChangeKey): key is RecipeChange["field"] => OF_SHOT.includes(key);

export const UnsavedContext = createContext<Unsaved>();
export const useUnsaved = (): Unsaved => useContext(UnsavedContext);
