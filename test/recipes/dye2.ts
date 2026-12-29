import { ask } from "../real/decaid.ts";

export const DYE2 = "dye2.reaplugin";

export interface Plugin {
  readonly id: string;
  readonly version: string;
  readonly autoLoad: boolean;
  readonly loaded: boolean;
}

export async function plugin(): Promise<Plugin> {
  const found = (await ask<Plugin[]>("GET", "/plugins")).find(({ id }) => id === DYE2);
  if (!found) throw new Error("This Decaid has no DYE2.");
  return found;
}
