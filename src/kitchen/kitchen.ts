import { createContext, useContext } from "solid-js";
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
import { FIRST_DRINKS, readDrinks, type Drinks } from "./drinks.ts";
import { FIRST_MILKS, readMilks, type Milks } from "./milks.ts";
import { NO_MUGS, readMugs, type Mugs } from "./mugs.ts";
import { EMPTY_SHELF, readShelfNotes, type ShelfNotes } from "./shelf-notes.ts";
import { FIRST_SCREENSAVER, readBrightness, readScreensaver, type Screensaver } from "./screensaver.ts";
import { NOT_SHARED, readSharedNotes, type SharedNotes } from "./shared-notes.ts";
import { FIRST_STEAM, STEAM_OPTIONS, type SteamOptions, type SteamSettings } from "./steaming.ts";
import { NO_TEAS, readTeas, type Teas } from "./teas.ts";
import { NO_STYLES, readStyles, type Styles } from "./tweaks.ts";
import { NOTHING_MEASURED, readWaterUse, WATER_OPTIONS, type WaterOptions, type WaterUse } from "./water.ts";
import type { VolumeUnit } from "./volume.ts";
import { NO_ONCE, readOnce, type OnceNotes } from "./wake-ups.ts";

export interface Preferences {
  readonly volumeUnit: VolumeUnit;
}

export interface Brightness {
  /** In percent, while nothing is dimmed. */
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
  /** Which drinks other apps have a recipe for. */
  readonly shared: Kept<SharedNotes>;
  readonly cleanings: Kept<Cleanings>;
  readonly water: Kept<WaterOptions>;
  /** What it has learned about how much everything takes from the tank. */
  readonly waterUse: Kept<WaterUse>;
  readonly mugs: Kept<Mugs>;
  readonly preferences: Kept<Preferences>;
  readonly screensaver: Kept<Screensaver>;
  readonly paintings: Kept<GatheredPaintings>;
  readonly link: Kept<GatheredLink>;
  /** What the tablet goes back to after the screensaver. */
  readonly brightness: Kept<Brightness>;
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
    shared: createKept(station, "shared", NOT_SHARED, readSharedNotes),
    cleanings: createKept(station, "cleanings", NO_CLEANINGS, readCleanings),
    water: createKept(station, "water", WATER_OPTIONS, readFlat),
    waterUse: createKept(station, "waterUse", NOTHING_MEASURED, readWaterUse),
    mugs: createKept(station, "mugs", NO_MUGS, readMugs),
    preferences: createKept(station, "preferences", { volumeUnit: "oz" }, readPreferences),
    screensaver: createKept(station, "screensaver", FIRST_SCREENSAVER, readScreensaver),
    paintings: createKept(station, "paintings", NO_PAINTINGS, readPaintings),
    link: createKept(station, "link", NO_LINK, readLink),
    brightness: createKept(station, "brightness", { usual: AS_THE_TABLET_WANTS }, readUsual),
    once: createKept(station, "once", NO_ONCE, readOnce),
  };
}

const readPreferences = ({ volumeUnit }: Parts): Preferences => ({ volumeUnit: volumeUnit === "ml" ? "ml" : "oz" });

/** Not 0, or a tablet could stay dark. */
const readUsual = ({ usual }: Parts, initial: Brightness): Brightness => ({
  usual: readBrightness(usual, initial.usual) || initial.usual,
});

export const KitchenContext = createContext<Kitchen>();
export const useKitchen = (): Kitchen => useContext(KitchenContext);
