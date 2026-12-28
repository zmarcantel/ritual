// What somebody thought of a shot, and what came before it with the same coffee.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import type { DrinkKind } from "../kitchen/drinks.ts";
import { WITHOUT_GRINDER, type CoffeeRecipe, type GrindKey } from "../kitchen/shelf-notes.ts";
import type { Coffee } from "../station/coffees.ts";
import { NOT_RATED, type Rating, type SavedShot, type ShotId, type Taste } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { ENOUGH, type Drink } from "./drink.ts";
import { FIELDS, type RecipeField } from "./recipe.ts";
import type { Shelf } from "./shelf.ts";

/** Something in the shot that isn't as its coffee's recipe says. */
export type RecipeChange =
  | { readonly field: RecipeField; readonly from: number | string | undefined; readonly to: number | string }
  | { readonly field: "profile"; readonly from: string | undefined; readonly to: string };

/** A drink that nobody has rated yet. */
export interface Unrated {
  readonly name: string;
  readonly shot: Shot;
  readonly coffee: string | undefined;
}

export interface Tasting {
  /** Of this drink's shot. `undefined` if there's none, or if Decaid doesn't save it. */
  readonly rating: Rating | undefined;
  rate(change: Partial<Rating>): void;
  /** The one before this drink's, with the same coffee. Those that were stopped early don't count. */
  readonly last: SavedShot | Shot | undefined;
  /** The same, to draw behind this one. Only since Ritual was opened. */
  readonly behind: Shot | undefined;
  readonly lastTastes: readonly Taste[];
  /** What `saveRecipe` would change. Empty unless the shot was good enough to offer it. */
  readonly changes: readonly RecipeChange[];
  saveRecipe(): void;
  /** Whether that was done for this drink's shot. */
  readonly isSaved: boolean;
  readonly unrated: Unrated | undefined;
  /** Whether it can be asked about before the next shot. */
  readonly asksNow: boolean;
  /** Asks again once the next shot is pouring. */
  askLater(): void;
  /** Doesn't ask about that one any more. */
  dismiss(): void;
  rateLast(change: Partial<Rating>): void;
}

/** What a shot was made of, as it was when it began. */
interface Made {
  readonly kind: DrinkKind;
  /** What it was called then. Somebody may have removed it since. */
  readonly name: string;
  /** What it was when the shot began. A lungo that becomes a latte is still a lungo's shot. */
  readonly shotFor: DrinkKind;
  readonly coffee: Coffee | undefined;
  readonly profile: CoffeeRecipe["profile"];
  readonly grindKey: GrindKey;
}

export function createTasting(station: Station, shelf: Shelf, drink: Drink): Tasting {
  const { history } = station;
  /** By the shot's number. Only this drink's and the last one's matter. */
  const [made, setMade] = createSignal<Readonly<Record<number, Made>>>({});
  const [saved, setSaved] = createSignal<ShotId>();
  const [later, setLater] = createSignal<number>();
  const [dismissed, setDismissed] = createSignal<number>();
  const idOf = (shot: Shot | undefined) => (shot?.phase === "over" ? shot.id : undefined);

  const asked = createMemo(() => shelf.chosen && pick(shelf.chosen), {
    // Not again each time that its bag is counted down.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  createEffect(asked, (coffee) => {
    if (coffee) void history.ask(coffee);
  });
  let begun = untrack(() => station.shots.latest?.number ?? 0);
  let noted = begun;
  createEffect(
    () => station.shots.latest,
    (shot) => {
      if (!shot) return;
      const now = untrack(() => ({
        kind: drink.kind,
        name: drink.about.name,
        shotFor: drink.kind,
        coffee: shelf.chosen,
        profile: shelf.current.profile,
        grindKey: shelf.grindKey,
      }));
      if (shot.number > begun) {
        begun = shot.number;
        setMade((before) => ({ ...lastOf(before), [shot.number]: now }));
      }
      if (shot.phase !== "over" || shot.number <= noted) return;
      noted = shot.number;
      if (!shot.id) return;
      void history.note(shot.id, { seconds: Math.round(shot.seconds * 10) / 10 }).then(() => {
        if (now.coffee) void history.ask(pick(now.coffee));
      });
    },
  );
  /** Somebody may choose milk after the shot, so what it became is only known at the end. */
  createEffect(
    () =>
      drink.stage === "done" && drink.shot
        ? { number: drink.shot.number, kind: drink.kind, name: drink.about.name }
        : undefined,
    (done) => {
      if (!done) return;
      setMade((before) => {
        const mine = before[done.number];
        return mine ? { ...before, [done.number]: { ...mine, kind: done.kind, name: done.name } } : before;
      });
    },
  );

  const rating = createMemo(() => {
    const id = idOf(drink.shot);
    return id && (history.ratings[id] ?? NOT_RATED);
  });
  /** One that doesn't say what ground it can be from before there was more than one. */
  const isSameGrinder = ({ grinder }: SavedShot) =>
    grinder?.burrs === undefined || shelf.grindKey === WITHOUT_GRINDER || grinder.burrs === shelf.grindKey;
  /** This coffee's others on this grinder that ran to the end, the latest first. */
  const earlier = createMemo(() => {
    const { chosen } = shelf;
    const mine = drink.shot?.id;
    return (chosen ? (history.of[chosen.id] ?? []) : []).filter(
      (shot) => shot.id !== mine && isWhole(shot) && isSameGrinder(shot),
    );
  });
  /** Another coffee's shot says nothing about this one, and nor does another grinder's. */
  const behind = createMemo(() => {
    const { lastShot } = drink;
    const its = lastShot && made()[lastShot.number];
    const isAlike = its?.coffee?.id === shelf.chosen?.id && (!its || its.grindKey === shelf.grindKey);
    return isAlike ? lastShot : undefined;
  });
  /** Decaid's list doesn't have it yet, for a moment. */
  const isNewer = () => {
    const now = behind();
    return now !== undefined && earlier().every(({ id }) => id !== now.id);
  };
  const shotFor = (shot: Shot | undefined) => shot && made()[shot.number]?.shotFor;
  const changes = createMemo((): readonly RecipeChange[] => {
    const { shot } = drink;
    const { chosen } = shelf;
    const stars = rating()?.stars;
    const recipe = chosen && shelf.recipeFor(chosen.id, shotFor(shot) ?? drink.kind);
    if (!shot?.recipe || !recipe || stars === undefined) return [];
    const others = earlier().flatMap((one) => one.rating.stars ?? []);
    const average = others.reduce((sum, one) => sum + one, 0) / Math.max(1, others.length);
    if (stars < average) return [];
    // Its grind would be saved for the wrong one.
    if (made()[shot.number]?.grindKey !== shelf.grindKey) return [];
    const now = shot.recipe;
    const found: RecipeChange[] = FIELDS.flatMap((field) => {
      const to = now[field];
      return to === undefined || to === recipe[field] ? [] : [{ field, from: recipe[field], to }];
    });
    const profile = made()[shot.number]?.profile?.title;
    if (profile && profile !== recipe.profile?.title) {
      found.push({ field: "profile", from: recipe.profile?.title, to: profile });
    }
    return found;
  });
  const unrated = createMemo((): Unrated | undefined => {
    const shot = drink.lastShot;
    const id = idOf(shot);
    if (!shot || !id || shot.number === dismissed() || history.ratings[id]?.stars !== undefined) return undefined;
    // Once this drink is finished, it's too late to ask about the one before.
    if (drink.shot?.phase === "over") return undefined;
    const about = made()[shot.number];
    return { name: about?.name ?? "Espresso", shot, coffee: about?.coffee && shelf.nameOf(about.coffee) };
  });

  return {
    get rating() {
      return rating();
    },
    rate(change) {
      const id = untrack(() => idOf(drink.shot));
      if (id) void history.note(id, change);
    },
    get last() {
      return isNewer() ? behind() : earlier()[0];
    },
    get behind() {
      return behind();
    },
    get lastTastes() {
      const id = behind()?.id;
      const rating = isNewer() ? id && history.ratings[id] : earlier()[0]?.rating;
      return rating ? rating.tastes : [];
    },
    get changes() {
      return changes();
    },
    saveRecipe() {
      const { shot, profile, set, kind } = untrack(() => ({
        shot: drink.shot,
        profile: drink.shot && made()[drink.shot.number]?.profile,
        set: shelf.current,
        kind: shotFor(drink.shot) ?? drink.kind,
      }));
      if (!shot?.recipe) return;
      const { dose = set.dose, targetYield = set.targetYield, grind, temperature } = shot.recipe;
      shelf.saveRecipe({ dose, targetYield, grind, temperature, profile }, kind);
      setSaved(shot.id);
    },
    get isSaved() {
      return saved() !== undefined && saved() === drink.shot?.id;
    },
    get unrated() {
      return unrated();
    },
    get asksNow() {
      return unrated() !== undefined && later() !== unrated()?.shot.number;
    },
    askLater: () => setLater(untrack(unrated)?.shot.number),
    dismiss: () => setDismissed(untrack(unrated)?.shot.number),
    rateLast(change) {
      const id = untrack(unrated)?.shot.id;
      if (id) void history.note(id, change);
    },
  };
}

const pick = ({ id, name, roaster }: Coffee) => ({ id, name, roaster });
/** Only the latest, so that it doesn't grow all day. */
const lastOf = (made: Readonly<Record<number, Made>>) => Object.fromEntries(Object.entries(made).slice(-1));

/** Without a weight or a target there's nothing to compare, so it counts. */
export function isWhole({ weight, recipe }: SavedShot): boolean {
  return weight === undefined || recipe.targetYield === undefined || weight >= recipe.targetYield * ENOUGH;
}

export const TastingContext = createContext<Tasting>();
export const useTasting = (): Tasting => useContext(TastingContext);
