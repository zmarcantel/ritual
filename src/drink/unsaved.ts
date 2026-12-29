// What's different from what's saved, where each value comes from, and saving it there. The guide's page on saving has the rules.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import { chocolateFor, hasOwnShot, settingsOf, withDrink, type DrinkSettings } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, paceOf, withMilk } from "../kitchen/milks.ts";
import { leastFor } from "../kitchen/steaming.ts";
import type { Drink } from "./drink.ts";
import type { RecipeChange, Tasting } from "./tasting.ts";

/** Each value comes from one of these, and goes back there. */
export type Source =
  | { readonly type: "coffee" }
  /** A drink with its own shot, such as a lungo, has a recipe of its own for each coffee. */
  | { readonly type: "coffeeInDrink" }
  | { readonly type: "drink" }
  | { readonly type: "milk" }
  | { readonly type: "pitcher" };

/** In the order in which a drink is made, which is how they're listed. */
const KEYS = [
  "profile",
  "dose",
  "grind",
  "targetYield",
  "temperature",
  "chocolate",
  "milk",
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
  /** Takes back the last save. */
  readonly undo: (() => void) | undefined;
}

const DRINK: Source = { type: "drink" };
const MILK: Source = { type: "milk" };

export function createUnsaved(kitchen: Kitchen, drink: Drink, tasting: Tasting): Unsaved {
  const { drinks, milks, steamOptions } = kitchen;
  const { turned } = drink;

  const ofShot = createMemo((): readonly Change[] => {
    // A drink's own ratio is for every coffee, so what's saved for one of them doesn't change that.
    const { shot } = settingsOf(drinks.now, tasting.shotFor);
    const source: Source = { type: hasOwnShot(shot) ? "coffeeInDrink" : "coffee" };
    return tasting.changes.map(({ field, from, to }) => ({ key: field, from, to, source }));
  });
  const ofRest = createMemo((): readonly Change[] => {
    const { adds, hasCoffee } = drink.about;
    const saved = settingsOf(drinks.now, drink.kind);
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
      add("milk", saved.milk, milk, DRINK);
      add("steamTime", step.savedTime, step.usualTime, step.hasOwnTime ? DRINK : MILK);
      add("steamFlow", flow, turned.milkUsed.flow, MILK);
      add("steamTemperature", temperature, turned.milkUsed.temperature, MILK);
      add("leastMilk", leastFor(steamOptions.now, density), step.least, { type: "pitcher" });
    }
    if (adds === "water") {
      add("waterAmount", saved.water.amount, water.amount, DRINK);
      add("waterTemperature", saved.water.temperature, water.temperature, DRINK);
      add("waterFlow", saved.water.flow, water.flow, DRINK);
    }
    return list;
  });
  const open = createMemo(() => [...ofShot(), ...ofRest()]);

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
  function saveOne(key: Exclude<ChangeKey, RecipeChange["field"]>): () => void {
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
      const from = open().find((change) => change.key === key)?.from;
      return { was: typeof from === "number" ? shown(from) : undefined, isUnsaved: from !== undefined };
    },
    save: (keys) =>
      untrack(() => {
        const chosen = open().filter(({ key }) => keys.includes(key));
        const fields = chosen.map(({ key }) => key).filter(isOfShot);
        const backs = chosen.flatMap(({ key }) => (isOfShot(key) ? [] : [saveOne(key)]));
        // Together, because the yield depends on the dose.
        if (fields.length > 0) backs.push(tasting.saveRecipe(fields));
        if (backs.length === 0) return;
        setSaved((now) => [...now.filter(({ key }) => !keys.includes(key)), ...chosen]);
        // Setting a signal to a function would call it.
        setUndo(() => () => {
          for (const back of backs) back();
          setSaved((now) => now.filter((change) => !chosen.includes(change)));
          setUndo(undefined);
        });
      }),
    get undo() {
      return undo();
    },
  };
}

const OF_SHOT: readonly ChangeKey[] = ["profile", "dose", "grind", "targetYield", "temperature"];
const isOfShot = (key: ChangeKey): key is RecipeChange["field"] => OF_SHOT.includes(key);

export const UnsavedContext = createContext<Unsaved>();
export const useUnsaved = (): Unsaved => useContext(UnsavedContext);
