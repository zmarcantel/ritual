import { createContext, useContext } from "solid-js";
import type { Station } from "./station.ts";

/** Hands the Station to every screen, without passing it from one to the next. */
export const StationContext = createContext<Station>();

/** The Station. Throws outside a `StationContext`, because then there isn't one. */
export const useStation = (): Station => useContext(StationContext);
