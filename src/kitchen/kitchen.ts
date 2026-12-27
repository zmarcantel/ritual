import { createContext, useContext } from "solid-js";
import type { Station } from "../station/station.ts";
import { createKept, readFlat, type Kept } from "./kept.ts";
import { STEAM_OPTIONS, type SteamOptions } from "./steaming.ts";

/** What the Steam tab makes when no drink is waiting for its milk. */
export interface PlainSteam {
  readonly seconds: number;
  readonly flow: number;
  readonly temperature: number;
}

/** What Ritual itself remembers. Decaid keeps it, so it's the same on every tablet. */
export interface Kitchen {
  readonly steam: Kept<PlainSteam>;
  readonly steamOptions: Kept<SteamOptions>;
}

export function createKitchen(station: Station): Kitchen {
  return {
    steam: createKept(station, "steam", { seconds: 25, flow: 0.8, temperature: 150 }, readFlat),
    steamOptions: createKept(station, "steamOptions", STEAM_OPTIONS, readFlat),
  };
}

export const KitchenContext = createContext<Kitchen>();
export const useKitchen = (): Kitchen => useContext(KitchenContext);
