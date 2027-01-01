// What somebody thought of a shot, and what came before it with the same coffee.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import type { DrinkKind, OwnProfile, OwnShot } from "../kitchen/drinks.ts";
import { WITHOUT_GRINDER, type CoffeeRecipe, type GrindKey } from "../kitchen/shelf-notes.ts";
import { styleOf, type Style, type StyleId } from "../kitchen/tweaks.ts";
import type { Coffee } from "../station/coffees.ts";
import { NOT_RATED, type Rating, type SavedShot, type Taste } from "../station/history.ts";
import type { Recipe } from "../station/machine-messages.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { ENOUGH, type Drink } from "./drink.ts";
import { FIELDS, yieldFor, type RecipeField } from "./recipe.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { Shelf } from "./shelf.ts";

/** Something in the shot that isn't as its coffee's recipe says. */
export type RecipeChange =
  | { readonly field: RecipeField; readonly from: number | string | undefined; readonly to: number | string }
  | { readonly field: "profile"; readonly from: string | undefined; readonly to: string };

/** A value of the shot, and what its coffee's recipe has. They may be the same. */
export interface ShotValue {
  readonly field: RecipeField;
  readonly from: number | string | undefined;
  readonly to: number | string | undefined;
}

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
  /** What that one was brewed with. */
  readonly profileBehind: string | undefined;
  readonly lastTastes: readonly Taste[];
  /** What was different in this drink's shot, and isn't saved. */
  readonly changes: readonly RecipeChange[];
  /** Everything that can be saved about this drink's shot, changed or not. Without a coffee, there's nowhere to save it. */
  readonly values: readonly ShotValue[];
  /** What somebody would rather have had, which is then saved in the place of what the shot had. What it gives back undoes that. */
  wish(part: Partial<Recipe>): () => void;
  /** Its dose, with that in it. */
  readonly dose: number | undefined;
  /** Saves these of them. What it gives back undoes that. */
  saveRecipe(fields: readonly RecipeChange["field"][]): () => void;
  /** Which drink the shot was for. A lungo that became a latte is still a lungo's shot. */
  readonly shotFor: DrinkKind;
  /** The style that the shot was made with, as it is now. */
  readonly shotStyle: Style | undefined;
  /** Says that the shot was made in a style after all, when somebody makes one of it. `undefined` takes that back. */
  restyle(id: StyleId | undefined): void;
  /** Says that the shot was for this drink after all, when somebody makes a new one of it. */
  makeItFor(kind: DrinkKind): void;
  /** What a drink has to have of its own, so that its shot is like this one in these. */
  asOwnShot(fields: readonly RecipeChange["field"][]): OwnShot;
  /** What its coffee would have been made with, without the style. */
  readonly usual: CoffeeRecipe | undefined;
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
  readonly style: StyleId | undefined;
  readonly coffee: Coffee | undefined;
  readonly profile: CoffeeRecipe["profile"];
  readonly grindKey: GrindKey;
}

export function createTasting(station: Station, { drinkStyles }: Kitchen, shelf: Shelf, drink: Drink): Tasting {
  const { history } = station;
  /** By the shot's number. Only this drink's and the last one's matter. */
  const [made, setMade] = createSignal<Readonly<Record<number, Made>>>({});
  const [later, setLater] = createSignal<number>();
  const [dismissed, setDismissed] = createSignal<number>();
  /** For one shot only. */
  const [wished, setWished] = createSignal<{ readonly shot: number; readonly part: Partial<Recipe> }>();
  /** What the shot was made with, and on top of that, what somebody would rather have had. */
  const wanted = createMemo((): Shot["recipe"] => {
    const { shot } = drink;
    const its = wished();
    return shot?.recipe && { ...shot.recipe, ...(its?.shot === shot.number ? its.part : {}) };
  });
  const idOf = (shot: Shot | undefined) => (shot?.phase === "over" ? shot.id : undefined);

  const asked = createMemo(() => shelf.chosen && shelf.naming.asked(shelf.chosen), {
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
        style: drink.turned.style?.id,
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
      // So that whoever goes back and forth between bags finds this one on top.
      if (now.coffee) history.addBrewed(now.coffee);
      void station.visualizer.follow(shot.id, shot.seconds);
      void history.note(shot.id, { seconds: Math.round(shot.seconds * 10) / 10 }).then(() => {
        if (now.coffee) void history.ask(untrack(() => shelf.naming.asked(now.coffee!)));
      });
    },
  );
  /** Decaid saves the weight when it's done with the shot, and the cup may stay for more. */
  let savedWeight: { readonly number: number; readonly weight: number | undefined } | undefined;
  createEffect(
    () => ({ shot: station.shots.latest, isLifted: station.shots.isCupLifted }),
    ({ shot, isLifted }) => {
      if (shot?.phase !== "over" || !shot.id) return;
      const weight = shot.weight === undefined ? undefined : Math.round(shot.weight * 10) / 10;
      if (savedWeight?.number !== shot.number) savedWeight = { number: shot.number, weight };
      if (!isLifted || weight === undefined || weight === savedWeight.weight) return;
      savedWeight = { number: shot.number, weight };
      const coffee = untrack(() => made()[shot.number]?.coffee);
      void history.note(shot.id, { weight }).then(() => {
        if (coffee) void history.ask(untrack(() => shelf.naming.asked(coffee)));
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
  const styleFor = (shot: Shot | undefined) => styleOf(drinkStyles.now, shot && made()[shot.number]?.style);
  const profileUsed = (shot: Shot | undefined) => shot && made()[shot.number]?.profile;
  const savedRecipe = (style: Style | undefined, using?: OwnProfile) => {
    const { chosen } = shelf;
    return chosen && shelf.recipeFor(chosen.id, shotFor(drink.shot) ?? drink.kind, style, using);
  };
  /** The shot's profile, if its coffee is saved with another one. */
  const otherProfile = () => {
    const profile = profileUsed(drink.shot);
    const saved = savedRecipe(undefined)?.profile;
    return profile && saved && profile.title !== saved.title ? { profile, saved } : undefined;
  };
  /** How this shot's coffee is made in the drink that it was for, with the shot's profile. */
  const recipeWith = (style: Style | undefined) => {
    const other = otherProfile();
    // How hot it brews is the profile's own until somebody has dialed it in.
    return savedRecipe(style, other && { profile: other.profile, temperature: undefined });
  };
  const compared = createMemo(() => {
    const { shot } = drink;
    const now = wanted();
    const recipe = recipeWith(styleFor(shot));
    if (!shot || !now || !recipe) return undefined;
    // Its grind would be saved for the wrong one.
    if (made()[shot.number]?.grindKey !== shelf.grindKey) return undefined;
    const other = otherProfile();
    // The yield follows the dose, and nobody turned it for that.
    const before = { ...recipe, targetYield: yieldFor(recipe, now.dose ?? recipe.dose) };
    const values = FIELDS.flatMap((field): readonly ShotValue[] =>
      field === "temperature" && before.temperature === undefined
        ? []
        : [{ field, from: before[field], to: now[field] }],
    );
    const { title } = other?.profile ?? {};
    return { values, other: title ? { from: other?.saved.title ?? undefined, to: title } : undefined };
  });
  const changes = createMemo((): readonly RecipeChange[] => {
    const { values = [], other } = compared() ?? {};
    const found = values.flatMap(({ field, from, to }): readonly RecipeChange[] =>
      to === undefined || to === from ? [] : [{ field, from, to }],
    );
    return other ? [...found, { field: "profile", ...other }] : found;
  });
  /** What the shot's profile brews at without the style. Under one that sets it, nobody knows. */
  function profilesOwn(shot: Shot): number | undefined {
    const by = styleFor(shot)?.changes.brewTemperature;
    const now = shot.recipe?.temperature;
    return by?.type === "to" || now === undefined ? undefined : now - (by?.value ?? 0);
  }
  /** Changes what's known about the shot of this drink. */
  function correct(part: Partial<Pick<Made, "style" | "shotFor">>): void {
    const number = untrack(() => drink.shot?.number);
    setMade((before) => {
      const mine = number === undefined ? undefined : before[number];
      return mine && number !== undefined ? { ...before, [number]: { ...mine, ...part } } : before;
    });
  }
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
    get profileBehind() {
      return profileUsed(behind())?.title ?? undefined;
    },
    get lastTastes() {
      const id = behind()?.id;
      const rating = isNewer() ? id && history.ratings[id] : earlier()[0]?.rating;
      return rating ? rating.tastes : [];
    },
    get changes() {
      return changes();
    },
    get values() {
      return compared()?.values ?? [];
    },
    wish: (part) =>
      untrack(() => {
        const { shot } = drink;
        const initial = wished();
        if (!shot) return () => undefined;
        const old = initial?.shot === shot.number ? initial.part : {};
        setWished({ shot: shot.number, part: { ...old, ...part } });
        return () => void setWished(initial);
      }),
    get dose() {
      return wanted()?.dose;
    },
    saveRecipe: (fields) =>
      untrack(() => {
        const { shot } = drink;
        const kind = shotFor(shot) ?? drink.kind;
        // Without the style, or what that changes would be the coffee's from now on.
        const before = recipeWith(undefined);
        const style = styleFor(shot)?.changes;
        const now = wanted();
        if (!before || !now) return () => undefined;
        const has = (field: RecipeChange["field"]) => fields.includes(field);
        const dose = (has("dose") ? now.dose : undefined) ?? before.dose;
        const other = otherProfile();
        const { dose: madeWith = dose, targetYield: made = before.targetYield } = now;
        const asSaved = style?.dose ? yieldFor({ dose: madeWith, targetYield: made }, dose) : made;
        return shelf.saveRecipe(
          {
            dose,
            targetYield: has("targetYield") ? asSaved : yieldFor(before, dose),
            grind: (has("grind") ? now.grind : undefined) ?? before.grind,
            temperature:
              (has("temperature") ? now.temperature : undefined) ??
              before.temperature ??
              (other && shot && profilesOwn(shot)),
            profile: has("profile") || !other ? before.profile : other.saved,
          },
          kind,
          // Also when the profile itself isn't saved. What was found with it would be wrong with the coffee's.
          { dialedWith: before.profile?.title ?? undefined },
        );
      }),
    get shotFor() {
      return shotFor(drink.shot) ?? drink.kind;
    },
    get shotStyle() {
      return styleFor(drink.shot);
    },
    restyle: (style) => correct({ style }),
    makeItFor: (kind) => correct({ shotFor: kind }),
    asOwnShot(fields) {
      const { shot } = drink;
      const now = wanted();
      if (!shot || !now) return {};
      const has = (field: RecipeChange["field"]) => fields.includes(field);
      const profile = has("profile") ? profileUsed(shot) : undefined;
      return {
        dose: has("dose") ? now.dose : undefined,
        ratio: has("targetYield") && now.dose && now.targetYield ? now.targetYield / now.dose : undefined,
        temperature: has("temperature") ? now.temperature : undefined,
        profile: profile && { profile, temperature: profilesOwn(shot) },
      };
    },
    get usual() {
      return recipeWith(undefined);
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

/** Only the latest, so that it doesn't grow all day. */
const lastOf = (made: Readonly<Record<number, Made>>) => Object.fromEntries(Object.entries(made).slice(-1));

/** Without a weight or a target there's nothing to compare, so it counts. */
export function isWhole({ weight, recipe }: SavedShot): boolean {
  return weight === undefined || recipe.targetYield === undefined || weight >= recipe.targetYield * ENOUGH;
}

export const TastingContext = createContext<Tasting>();
export const useTasting = (): Tasting => useContext(TastingContext);
