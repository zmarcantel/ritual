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

/** Only what can be made has a `make`, so nobody can miss that it takes another coffee. The drink is at Setup at once, and its values follow. */
export type Chance =
  | { readonly type: "ready"; make(): Promise<void> }
  /** Its coffee was removed, so it's made with `instead`. Somebody has to agree to that first. */
  | { readonly type: "otherCoffee"; readonly removed: string; readonly instead: Coffee; make(): Promise<void> }
  | { readonly type: "not"; readonly why: NotAgain };

export interface Again {
  chanceOf(shot: EarlierShot): Chance;
  /** Its coffee on the shelf. One from another skin only has its name. */
  coffeeOf(shot: EarlierShot): Coffee | undefined;
  /** Which drink it was, or the one that it was like, if somebody has removed it. */
  kindOf(shot: EarlierShot): DrinkKind | undefined;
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
  function chanceOf(shot: EarlierShot): Chance {
    if (!CAN_LEAVE.has(drink.stage)) return { type: "not", why: "drinkUnderWay" };
    if (station.machine?.profile?.isForDrinking === false) return { type: "not", why: "cleaning" };
    const coffee = coffeeOf(shot);
    if (coffee || !shot.coffee) return { type: "ready", make: () => make(shot, coffee, shot.recipe.grind) };
    // After a shot, somebody may have chosen another one for the next drink, and this is that.
    const instead = shelf.next ?? shelf.chosen;
    if (!instead) return { type: "not", why: "coffeeIsGone" };
    // The removed coffee's grind says nothing about this one, which has its own.
    return { type: "otherCoffee", removed: shot.coffee.name, instead, make: () => make(shot, instead, undefined) };
  }
  async function make(shot: EarlierShot, coffee: Coffee | undefined, grind: string | undefined): Promise<void> {
    // A shot that nobody noted a drink with is all that's known, and that's an espresso.
    const { kind, isDone } = untrack(() => ({ kind: kindOf(shot) ?? "espresso", isDone: drink.stage === "done" }));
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
    const { dose, targetYield, temperature } = shot.recipe;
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
  }

  return { chanceOf, coffeeOf, kindOf };
}

export const AgainContext = createContext<Again>();
export const useAgain = (): Again => useContext(AgainContext);
