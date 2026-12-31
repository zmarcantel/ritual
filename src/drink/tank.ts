// Whether there's enough water in the tank, for this drink too. The guide's page on water has the rules.

import { createContext, createMemo, useContext } from "solid-js";
import { aboutDrink, settingsOf, type DrinkKind, type OwnShot } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk } from "../kitchen/milks.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import { stopsAt, type SteamSettings } from "../kitchen/steaming.ts";
import { percentOf, waterFor } from "../kitchen/water.ts";
import { isMaking, type Operation } from "../station/machine-state.ts";
import type { Station } from "../station/station.ts";
import type { Adjusted } from "./adjusted.ts";
import type { Drink } from "./drink.ts";
import type { HotWater } from "./hot-water.ts";
import { isTankEmpty } from "./in-the-way.ts";
import { usualSteamTime } from "./milk.ts";
import { withOwnShot } from "./own-shot.ts";
import type { Shelf } from "./shelf.ts";
import { createStillLevel } from "./still-level.ts";

/** What there isn't enough water for, such as "Flat White", and how many mm that takes. */
export interface Shortage {
  readonly what: string;
  readonly needs: number;
}

/** What a drink is made with, and how many mm of water it takes. `undefined` until every part of it has been measured often enough. */
export interface DrinkWater {
  readonly dose: number | undefined;
  readonly targetYield: number | undefined;
  /** In seconds. */
  readonly steam: number | undefined;
  /** In ml. */
  readonly added: number | undefined;
  readonly mm: number | undefined;
}

export interface Tank {
  /** In mm, and still while the machine runs. `undefined` until the machine has said. */
  readonly level: number | undefined;
  /** In percent of a usual refill. `undefined` until Ritual knows what's usual. */
  readonly filled: number | undefined;
  /** At or below **Warn at**, and not empty yet. Never with a refill kit. */
  readonly isLow: boolean;
  /** At or below **Fill for the morning at**. Never with a refill kit. */
  readonly needsFilling: boolean;
  /** Never below `blockAt`. */
  readonly warnAt: number;
  /** `undefined` until the machine has said. */
  readonly blockAt: number | undefined;
  /** What the drink that's being made still needs, if there isn't enough for it. */
  readonly shortage: Shortage | undefined;
  /** The same for the next tap on this, which may be for something else than the drink. */
  shortageFor(what: Operation | "cleaning"): Shortage | undefined;
  /** What this drink takes from start to end, with the coffee and the milk in use. */
  ofDrink(kind: DrinkKind): DrinkWater;
}

export function createTank(
  station: Station,
  kitchen: Kitchen,
  shelf: Pick<Shelf, "chosen" | "recipeFor">,
  drink: Drink,
  steam: Adjusted<SteamSettings>,
  hotWater: HotWater,
): Tank {
  const use = () => kitchen.waterUse.now;
  const water = () => station.machine?.water;
  const level = createStillLevel(station);
  const hasKit = () => station.machine?.hasRefillKit === true;
  const warnAt = () => Math.max(kitchen.water.now.warnAt, water()?.refillLevel ?? 0);
  // Once it is, it stays until the level is clearly higher, or a notice would come and go when it sways around the limit.
  const needsFilling = createMemo<boolean>((was) => {
    const now = level();
    return now !== undefined && !hasKit() && Math.round(now) <= kitchen.water.now.fillAt + (was ? 1 : 0);
  });
  const ofShot = (dose: number, targetYield: number) => waterFor(use().espresso, dose + targetYield);
  const ofSteam = (seconds: number, flow: number) => waterFor(use().steam, Math.max(0, seconds) * flow);
  const ofWater = (ml: number) => waterFor(use().hotWater, Math.max(0, ml));

  /** Only what's still to come. */
  const stillNeeds = createMemo(() => {
    const { about, recipe, stage } = drink;
    if (stage === "done") return 0;
    const shot = about.hasCoffee && !drink.shot ? ofShot(recipe.dose, recipe.targetYield) : 0;
    return sum(shot, stillAdds());
  });
  function stillAdds(): number | undefined {
    const { adds } = drink.about;
    if (adds === "milk") return ofSteam(drink.milk.time - drink.added, drink.milk.steam.flow);
    return adds === "water" ? ofWater(drink.turned.settings.water.amount - drink.added) : 0;
  }

  function shortage(what: string, needs: number | undefined): Shortage | undefined {
    const now = level();
    const refillLevel = water()?.refillLevel;
    const state = station.machine?.readings?.state;
    // It's known to be enough or not before it starts. After that, the pump moves the level too.
    if (
      !needs ||
      now === undefined ||
      refillLevel === undefined ||
      !state ||
      isMaking(state) ||
      hasKit() ||
      isTankEmpty(station)
    )
      return undefined;
    return now - needs < refillLevel ? { what, needs } : undefined;
  }
  /** Without a coffee, what's in the machine stands in for it. */
  function shotOf(kind: DrinkKind, own: OwnShot): Pick<CoffeeRecipe, "dose" | "targetYield"> {
    const { chosen } = shelf;
    const recipe = chosen && shelf.recipeFor(chosen.id, kind, undefined);
    if (recipe) return recipe;
    const { dose, targetYield, temperature } = drink.recipe;
    const now = { dose, targetYield, temperature, profile: undefined };
    return kind === drink.kind ? now : withOwnShot(now, own);
  }
  const ofThisDrink = createMemo(() => shortage(drink.about.name, stillNeeds()));

  return {
    get level() {
      return level();
    },
    get filled() {
      const now = level();
      const blockAt = water()?.refillLevel;
      return now === undefined || blockAt === undefined ? undefined : percentOf(now, use(), blockAt);
    },
    get isLow() {
      const now = level();
      // Rounded, as it's shown.
      return now !== undefined && !hasKit() && !isTankEmpty(station) && Math.round(now) <= warnAt();
    },
    get needsFilling() {
      return needsFilling();
    },
    get warnAt() {
      return warnAt();
    },
    get blockAt() {
      return water()?.refillLevel;
    },
    get shortage() {
      return ofThisDrink();
    },
    shortageFor(what) {
      const { waitsFor } = drink;
      switch (what) {
        case "espresso":
          return ofThisDrink();
        case "steam": {
          if (waitsFor === "milk") return ofThisDrink();
          const { seconds, flow } = steam.now;
          return shortage("pitcher", ofSteam(stopsAt(seconds, kitchen.steamOptions.now), flow));
        }
        case "hotWater":
          return waitsFor === "water" ? ofThisDrink() : shortage("mug", ofWater(hotWater.full - hotWater.poured));
        // If the estimate is wrong, no drink is lost.
        case "flush":
        case "cleaning":
          return undefined;
      }
    },
    ofDrink(kind) {
      const { hasCoffee, adds } = aboutDrink(kitchen.drinks.now, kind);
      const settings = settingsOf(kitchen.drinks.now, kind);
      const { dose, targetYield } = shotOf(kind, settings.shot);
      const milk = chosenMilk(kitchen.milks.now);
      const seconds = usualSteamTime(kitchen, kind, milk);
      const added = adds === "milk" ? ofSteam(seconds, milk.flow) : adds ? ofWater(settings.water.amount) : 0;
      return {
        dose: hasCoffee ? dose : undefined,
        targetYield: hasCoffee ? targetYield : undefined,
        steam: adds === "milk" ? seconds : undefined,
        added: adds === "water" ? settings.water.amount : undefined,
        mm: sum(hasCoffee ? ofShot(dose, targetYield) : 0, added),
      };
    },
  };
}

/** A drink is only as well known as its least known part. */
const sum = (one: number | undefined, other: number | undefined): number | undefined =>
  one === undefined || other === undefined ? undefined : one + other;

export const TankContext = createContext<Tank>();
export const useTank = (): Tank => useContext(TankContext);
