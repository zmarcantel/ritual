import { createContext, useContext } from "solid-js";
import type { Station } from "../station/station.ts";
import { createKept, readFlat, type Kept, type Parts } from "./kept.ts";
import { NO_MUGS, readMugs, type Mugs } from "./mugs.ts";
import { STEAM_OPTIONS, type SteamOptions } from "./steaming.ts";
import { NO_TEAS, readTeas, type Teas } from "./teas.ts";
import type { VolumeUnit } from "./volume.ts";

/** What the Steam tab makes when no drink is waiting for its milk. */
export interface PlainSteam {
  readonly seconds: number;
  readonly flow: number;
  readonly temperature: number;
}

export interface Preferences {
  readonly volumeUnit: VolumeUnit;
}

/** What Ritual itself remembers. Decaid keeps it, so it's the same on every tablet. */
export interface Kitchen {
  readonly steam: Kept<PlainSteam>;
  readonly steamOptions: Kept<SteamOptions>;
  readonly teas: Kept<Teas>;
  readonly mugs: Kept<Mugs>;
  readonly preferences: Kept<Preferences>;
}

export function createKitchen(station: Station): Kitchen {
  return {
    steam: createKept(station, "steam", { seconds: 25, flow: 0.8, temperature: 150 }, readFlat),
    steamOptions: createKept(station, "steamOptions", STEAM_OPTIONS, readFlat),
    teas: createKept(station, "teas", NO_TEAS, readTeas),
    mugs: createKept(station, "mugs", NO_MUGS, readMugs),
    preferences: createKept(station, "preferences", { volumeUnit: "oz" }, readPreferences),
  };
}

const readPreferences = ({ volumeUnit }: Parts): Preferences => ({ volumeUnit: volumeUnit === "ml" ? "ml" : "oz" });

export const KitchenContext = createContext<Kitchen>();
export const useKitchen = (): Kitchen => useContext(KitchenContext);
