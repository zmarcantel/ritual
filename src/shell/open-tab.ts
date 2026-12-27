import { createContext } from "solid-js";
import type { TabName } from "./tabs.ts";

/** Whether this tab opens again once the machine has done what the other one is for. */
export type AfterRun = "stay" | "comeBack";

/** Opens another tab, for the few buttons that lead to one. */
export const OpenTabContext = createContext<(tab: TabName, afterRun?: AfterRun) => void>(() => {});
