import type { SharedRecipeId } from "../station/shared-recipes.ts";
import type { DrinkKind } from "./drinks.ts";
import type { Parts } from "./kept.ts";

/** What Ritual remembers about the recipes that it shares with other apps. */
export interface SharedNotes {
  /** Drinks that had a recipe there. One that's gone now was removed in another app, so it doesn't come back by itself. */
  readonly had: readonly DrinkKind[];
  /** Other apps' own recipes that somebody was asked about. */
  readonly seen: readonly SharedRecipeId[];
}
export const NOT_SHARED: SharedNotes = { had: [], seen: [] };
const textsIn = <T extends string>(kept: unknown): readonly T[] =>
  Array.isArray(kept) ? kept.filter((each): each is T => typeof each === "string") : [];
export const readSharedNotes = ({ had, seen }: Parts): SharedNotes => ({ had: textsIn(had), seen: textsIn(seen) });
