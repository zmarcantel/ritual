// Making an earlier drink again. Everything that it had is turned for this drink, and nothing is saved.

import { createContext, flush, untrack, useContext } from "solid-js";
import { aboutDrink, isThere, type DrinkKind } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { WITHOUT_GRINDER } from "../kitchen/shelf-notes.ts";
import { grams, milliliters } from "../kitchen/units.ts";
import type { Coffee } from "../station/coffees.ts";
import type { EarlierShot } from "../station/saved-shot.ts";
import type { Station } from "../station/station.ts";
import type { Drink, Stage } from "./drink.ts";
import type { Shelf } from "./shelf.ts";

/** Why it can't be made now. */
export type NotAgain = "drinkUnderWay" | "cleaning" | "coffeeIsGone";

export interface Again {
  whyNot(shot: EarlierShot): NotAgain | undefined;
  /** Its coffee on the shelf. One from another skin only has its name. */
  coffeeOf(shot: EarlierShot): Coffee | undefined;
  /** Which drink it was, or the one that it was like, if somebody has removed it. */
  kindOf(shot: EarlierShot): DrinkKind | undefined;
  /** The drink is at Setup at once, and its values follow. */
  make(shot: EarlierShot): Promise<void>;
}

/** Nothing of a drink is lost then. */
const CAN_LEAVE: ReadonlySet<Stage> = new Set<Stage>(["setup", "brew", "done"]);

export function createAgain(station: Station, kitchen: Kitchen, shelf: Shelf, drink: Drink): Again {
  const { drinks, drinkStyles, milks } = kitchen;

  function coffeeOf({ coffee }: EarlierShot): Coffee | undefined {
    if (!coffee) return undefined;
    const { id, name, roaster } = coffee;
    return shelf.all?.find((each) => (id ? each.id === id : each.name === name && each.roaster === roaster));
  }
  function kindOf({ drink: noted }: EarlierShot): DrinkKind | undefined {
    // One that's gone is known by nothing else than what it was like.
    return [noted?.kind, noted?.like].find(
      (kind): kind is DrinkKind => kind !== undefined && isThere(drinks.now, kind as DrinkKind),
    );
  }
  function whyNot(shot: EarlierShot): NotAgain | undefined {
    if (!CAN_LEAVE.has(drink.stage)) return "drinkUnderWay";
    if (station.machine?.profile?.isForDrinking === false) return "cleaning";
    return shot.coffee && !coffeeOf(shot) ? "coffeeIsGone" : undefined;
  }

  return {
    whyNot,
    coffeeOf,
    kindOf,
    async make(shot) {
      if (untrack(() => whyNot(shot))) return;
      // A shot that nobody noted a drink with is all that's known, and that's an espresso.
      const { kind, coffee, isDone } = untrack(() => ({
        kind: kindOf(shot) ?? "espresso",
        coffee: coffeeOf(shot),
        isDone: drink.stage === "done",
      }));
      const { style, milk, water } = shot.drink ?? {};
      if (isDone) drink.startNew();
      else drink.open("setup");
      // Solid applies each a moment later, and the next one depends on it.
      flush();
      drink.become(kind);
      drinkStyles.change((now) => ({ ...now, chosen: now.all.find(({ id }) => id === style?.id)?.id }));
      if (milk) milks.change((now) => (now.all.some(({ id }) => id === milk.id) ? { ...now, chosen: milk.id } : now));
      flush();
      untrack(() => {
        const { adds } = aboutDrink(drinks.now, kind);
        if (adds === "milk" && milk) drink.milk.changeInDrink(grams(milk.inDrink));
        if (adds === "water" && water) {
          const { amount, temperature } = water;
          drink.turned.turnDrink({ water: { amount: milliliters(amount), temperature } });
        }
      });
      flush();
      const { dose, targetYield, grind, temperature } = shot.recipe;
      const isOnThis = untrack(() => {
        const burrs = shot.grinder?.burrs;
        return burrs === undefined || shelf.grindKey === WITHOUT_GRINDER || burrs === shelf.grindKey;
      });
      await shelf.makeLike(coffee?.id, {
        dose,
        targetYield,
        temperature,
        // Another grinder's number says nothing about this one.
        grind: isOnThis ? grind : undefined,
        profile: shot.profile,
      });
    },
  };
}

export const AgainContext = createContext<Again>();
export const useAgain = (): Again => useContext(AgainContext);
