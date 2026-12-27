import { createContext } from "solid-js";
import type { TabName } from "./tabs.ts";

/** Opens another tab, for the few buttons that lead to one. */
export const OpenTabContext = createContext<(tab: TabName) => void>(() => {});
