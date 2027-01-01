import { createContext, useContext } from "solid-js";
import { NO_INSIGHTS, readInsights, type InsightNotes } from "./insights.ts";
import { AS_THE_TABLET_WANTS } from "../station/display.ts";
import type { Station } from "../station/station.ts";
import { createKept, readFlat, type Kept, type Parts } from "./kept.ts";
import {
  NO_LINK,
  NO_PAINTINGS,
  readLink,
  readPaintings,
  type GatheredLink,
  type GatheredPaintings,
} from "./gathered.ts";
import { BREWING_OPTIONS, readBrewing, type BrewingOptions } from "./brewing.ts";
import { NO_CLEANINGS, readCleanings, type Cleanings } from "./cleanings.ts";
import { readCoffeeOrder, USUAL_ORDER, type CoffeeOrder } from "./coffee-sort.ts";
import { FIRST_DRINKS, readDrinks, type Drinks } from "./drinks.ts";
import { FIRST_MILKS, readMilks, type Milks } from "./milks.ts";
import { NO_MUGS, readMugs, type Mugs } from "./mugs.ts";
import { EMPTY_SHELF, readShelfNotes, type ShelfNotes } from "./shelf-notes.ts";
import { FIRST_SCREENSAVER, readPercent, readScreensaver, type Screensaver } from "./screensaver.ts";
import { NO_RENAMES, readRenames, type Renames } from "./renames.ts";
import { FIRST_RING_LIGHT, readRingLight, type RingLight } from "./ring-light.ts";
import { NOT_SHARED, readSharedNotes, type SharedNotes } from "./shared-notes.ts";
import { FIRST_STEAM, STEAM_OPTIONS, type SteamOptions, type SteamSettings } from "./steaming.ts";
import { NO_TEAS, readTeas, type Teas } from "./teas.ts";
import { NO_STYLES, readStyles, type Styles } from "./tweaks.ts";
import { NOTHING_MEASURED, readWaterUse, WATER_OPTIONS, type WaterOptions, type WaterUse } from "./water.ts";
import { COUNTED_IN, UNIT_CHOICES, type UnitChoices, type UnitKey } from "../components/units.ts";
import { NO_ONCE, readOnce, type OnceNotes } from "./wake-ups.ts";

/** As grams and Celsius are everywhere in coffee, and mugs in this country are in ounces. */
export const FIRST_UNITS: UnitChoices = { ...COUNTED_IN, drinkMilk: "oz", water: "oz" };

export interface Preferences {
  readonly units: UnitChoices;
  /** Whether coffees have a picture of their bag. Then an AI that reads a bag is asked for that too. */
  readonly bagPictures: boolean;
}

export const FIRST_PREFERENCES: Preferences = { units: FIRST_UNITS, bagPictures: false };

export interface Brightness {
  /** In percent, while Ritual doesn't change it. */
  readonly usual: number;
}

/** What Ritual itself remembers. Decaid keeps it, so it's the same on every tablet. */
export interface Kitchen {
  readonly steam: Kept<SteamSettings>;
  readonly steamOptions: Kept<SteamOptions>;
  readonly brewing: Kept<BrewingOptions>;
  readonly milks: Kept<Milks>;
  readonly drinks: Kept<Drinks>;
  readonly teas: Kept<Teas>;
  /** What's different about "Extra Hot", and which one is on. */
  readonly drinkStyles: Kept<Styles>;
  /** Which coffee is in the drink, and how each is made. */
  readonly shelf: Kept<ShelfNotes>;
  /** What the lists of coffees go by. */
  readonly coffeeOrder: Kept<CoffeeOrder>;
  /** What roasters and coffees were called before, for the shots from then. */
  readonly renames: Kept<Renames>;
  /** Which drinks other apps have a recipe for. */
  readonly shared: Kept<SharedNotes>;
  readonly cleanings: Kept<Cleanings>;
  readonly water: Kept<WaterOptions>;
  /** What it has learned about how much everything takes from the tank. */
  readonly waterUse: Kept<WaterUse>;
  readonly mugs: Kept<Mugs>;
  readonly preferences: Kept<Preferences>;
  readonly screensaver: Kept<Screensaver>;
  /** Which facts were on the screensaver, and when. */
  readonly insights: Kept<InsightNotes>;
  readonly paintings: Kept<GatheredPaintings>;
  readonly link: Kept<GatheredLink>;
  /** What the tablet goes back to after the screensaver. */
  readonly brightness: Kept<Brightness>;
  /** What lights a bag for its photo. */
  readonly ringLight: Kept<RingLight>;
  /** Which wake-up times are only for once. */
  readonly once: Kept<OnceNotes>;
}

export function createKitchen(station: Station): Kitchen {
  return {
    steam: createKept(station, "steam", { seconds: 25, ...FIRST_STEAM }, readFlat),
    steamOptions: createKept(station, "steamOptions", STEAM_OPTIONS, readFlat),
    brewing: createKept(station, "brewing", BREWING_OPTIONS, readBrewing),
    milks: createKept(station, "milks", FIRST_MILKS, readMilks),
    drinks: createKept(station, "drinks", FIRST_DRINKS, readDrinks),
    teas: createKept(station, "teas", NO_TEAS, readTeas),
    drinkStyles: createKept(station, "styles", NO_STYLES, readStyles),
    shelf: createKept(station, "shelf", EMPTY_SHELF, readShelfNotes),
    coffeeOrder: createKept(station, "coffeeOrder", USUAL_ORDER, readCoffeeOrder),
    renames: createKept(station, "renames", NO_RENAMES, readRenames),
    shared: createKept(station, "shared", NOT_SHARED, readSharedNotes),
    cleanings: createKept(station, "cleanings", NO_CLEANINGS, readCleanings),
    water: createKept(station, "water", WATER_OPTIONS, readFlat),
    waterUse: createKept(station, "waterUse", NOTHING_MEASURED, readWaterUse),
    mugs: createKept(station, "mugs", NO_MUGS, readMugs),
    preferences: createKept(station, "preferences", FIRST_PREFERENCES, readPreferences),
    screensaver: createKept(station, "screensaver", FIRST_SCREENSAVER, readScreensaver),
    insights: createKept(station, "insights", NO_INSIGHTS, readInsights),
    paintings: createKept(station, "paintings", NO_PAINTINGS, readPaintings),
    link: createKept(station, "link", NO_LINK, readLink),
    brightness: createKept(station, "brightness", { usual: AS_THE_TABLET_WANTS }, readUsual),
    ringLight: createKept(station, "ringLight", FIRST_RING_LIGHT, readRingLight),
    once: createKept(station, "once", NO_ONCE, readOnce),
  };
}

/**
 * What somebody has chosen, and what's new since then as it is at first. Until 0.5, only water had a choice, under another name. Until 0.7,
 * the milk in the drink was in the pitcher's unit, or in water's if the pitcher was in grams.
 */
export function readPreferences({ units, volumeUnit, bagPictures }: Parts): Preferences {
  const kept: Record<string, unknown> =
    typeof units === "object" && units !== null ? { ...units } : { water: volumeUnit };
  kept.drinkMilk ??= kept.milk === "ml" || kept.milk === "oz" ? kept.milk : kept.water;
  const read = (Object.keys(UNIT_CHOICES) as UnitKey[]).map((key) => {
    const choices: readonly unknown[] = UNIT_CHOICES[key];
    return [key, choices.includes(kept[key]) ? kept[key] : FIRST_UNITS[key]];
  });
  return { units: Object.fromEntries(read) as UnitChoices, bagPictures: bagPictures === true };
}

/** Not 0, or a tablet could stay dark. */
const readUsual = ({ usual }: Parts, initial: Brightness): Brightness => ({
  usual: readPercent(usual, initial.usual) || initial.usual,
});

export const KitchenContext = createContext<Kitchen>();
export const useKitchen = (): Kitchen => useContext(KitchenContext);
