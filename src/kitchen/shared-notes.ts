import type { DrinkKind } from "./drinks.ts";
import type { Parts } from "./kept.ts";

/** What Ritual remembers about the recipes that it shares with other apps. */
export interface SharedNotes {
  /** Drinks that had a recipe there. One that's gone now was removed in another app, so it doesn't come back by itself. */
  readonly had: readonly DrinkKind[];
}
export const NOT_SHARED: SharedNotes = { had: [] };
export const readSharedNotes = ({ had }: Parts): SharedNotes => ({
  had: Array.isArray(had) ? had.filter((kind): kind is DrinkKind => typeof kind === "string") : [],
});
