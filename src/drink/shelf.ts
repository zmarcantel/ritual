// The coffees that somebody has, and which one is in the drink.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import { within } from "../components/range.ts";
import { createUnits } from "../components/units.ts";
import {
  hasOwnShot,
  profileOf,
  settingsOf,
  withDrink,
  type DrinkKind,
  type OwnProfile,
  type OwnShot,
} from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import {
  WITHOUT_GRINDER,
  type CoffeeRecipe,
  type GrindKey,
  type ProfileTitle,
  type ShelfNotes,
} from "../kitchen/shelf-notes.ts";
import { isOfEither, isSameName, withCoffee, withRoaster } from "../kitchen/renames.ts";
import { changesShot, chosenStyle, styleOf, type Style } from "../kitchen/tweaks.ts";
import type { Added } from "../station/added.ts";
import type {
  Bag,
  BagChange,
  BagId,
  Coffee,
  CoffeeId,
  CoffeeChange,
  CoffeeNames,
  NewCoffee,
} from "../station/coffees.ts";
import type { CommandResult } from "../station/command.ts";
import {
  burrsText,
  makeOf,
  USUAL_STEP,
  type BurrsId,
  type GrinderRecord,
  type GrinderRecordId,
} from "../station/grinder.ts";
import { atTemperature, type BrewsWith } from "../station/machine.ts";
import type { SavedProfile } from "../station/profiles.ts";
import type { Station } from "../station/station.ts";
import { byRoaster, mostOf, recentOf } from "./coffee-order.ts";
import type { Drink } from "./drink.ts";
import { copyGrinds, grinderUsed, guessGrind, isGrinderUnknown, keyOf, type GrinderUsed } from "./grinds.ts";
import { asOwn, dialIn, firstProfile, followingDrinks, isDialedIn, usedProfile, withDialIn } from "./dial-in.ts";
import { createFromShots } from "./from-shots.ts";
import { createNaming, type Naming } from "./naming.ts";
import { differenceFrom, mergedShot, withOwnShot } from "./own-shot.ts";
import { FIELDS, YIELDS, type Making, type RecipeField } from "./recipe.ts";
import { STYLE_KEY_OF, styledShot, tweaked } from "./styled.ts";
import { createTelling } from "./tell-machine.ts";

export interface Undo {
  /** What was done, such as "Finished a bag of Huila, 162g left." */
  readonly text: string;
  run(): void;
}

/** What an earlier shot was made with, as far as anybody knows. */
export type ShotLike = Partial<CoffeeRecipe>;

interface SavingMore {
  readonly coffee?: CoffeeId | undefined;
  readonly dialedWith?: ProfileTitle | undefined;
}

export interface Shelf {
  /** `undefined` until Decaid has said. */
  readonly all: readonly Coffee[] | undefined;
  /** At most three, the most first. */
  readonly mostBrewed: readonly Coffee[];
  /** What a long list starts with, at most three of each and none of them twice. The one that's in use isn't what somebody looks for. */
  readonly brewedFirst: { readonly recently: readonly Coffee[]; readonly most: readonly Coffee[] };
  readonly chosen: Coffee | undefined;
  readonly next: Coffee | undefined;
  readonly usual: Coffee | undefined;
  /** What the coffees of shots are called now. */
  readonly naming: Naming;
  /** With the roaster too if another coffee has the same name: "Huila, Harbor". */
  nameOf(coffee: Coffee): string;
  /** In the drink that's being made, or with another profile than it has there. */
  recipeOf(id: CoffeeId, using?: OwnProfile): CoffeeRecipe | undefined;
  /** The coffee's own profile, in place of the drink's. */
  ownProfileOf(id: CoffeeId): CoffeeRecipe["profile"];
  /** The same, as this drink needs it: a lungo has a ratio of its own. And with a style on top, if there's one. */
  recipeFor(id: CoffeeId, kind: DrinkKind, style: Style | undefined, using?: OwnProfile): CoffeeRecipe | undefined;
  /** Makes the next shot as the drink and its style say, after somebody changed what those have of their own. */
  makeAgain(): void;
  /**
   * Makes the next shot with this coffee and these values, as if somebody had turned each of them, so nothing is saved. What isn't given
   * is as the coffee has it. Without a coffee, only the values change.
   */
  makeLike(id: CoffeeId | undefined, values: ShotLike): Promise<void>;
  /** With the one in use first. */
  bagsOf(coffee: Coffee): readonly Bag[];
  /** What a shot is kept with, whether anybody has seen it or not. */
  bagFor(coffee: Coffee): Bag | undefined;
  /** What's left in the bag in use, if that's less than a dose. */
  readonly tooLittle: number | undefined;
  /** Whether nobody has made a shot from the bag in use yet, so that the grind may be off. */
  readonly isBagFresh: boolean;
  readonly grinder: GrinderUsed | undefined;
  /** Which grinds count now. */
  readonly grindKey: GrindKey;
  /** From now on, this one grinds, with these burrs. */
  useGrinder(id: GrinderRecordId, burrs: BurrsId): Promise<CommandResult>;
  removeGrinder(id: GrinderRecordId): Promise<CommandResult>;
  /** One whose record another app changed. */
  readonly unsettled: GrinderRecord | undefined;
  /** Whether somebody has yet to see that. */
  readonly asksToSettle: boolean;
  /** Doesn't ask by itself any more, until it's changed again. */
  settleLater(): void;
  /** Whether this coffee was never on this grinder, but on another. Then the grind is only a guess, if there's any. */
  readonly isNewToGrinder: boolean;
  readonly guessedGrind: string | undefined;
  /** Whether nobody said which grinder its grind is from, because another skin made its last shot. */
  readonly isGrinderUnknown: boolean;
  /** Where the grinder was left, if this drink needs it somewhere else and nobody turned a dial for that. */
  readonly grinderWasAt: string | undefined;
  readonly countsBags: boolean;
  /** Whether the coffee in the drink has no bag that anybody opened. It can be brewed all the same. */
  readonly hasNoBag: boolean;
  countBags(counts: boolean): void;
  /** For this drink, or for the next one if this one's shot is pulled. */
  choose(id: CoffeeId): void;
  makeUsual(id: CoffeeId): void;
  isTaken(names: CoffeeNames, besides?: CoffeeId): boolean;
  /** Its recipe starts as that of `like`, or as what's set now. */
  add(coffee: NewCoffee, bag: BagChange, like: CoffeeId | undefined): Promise<Added<CoffeeId>>;
  /** Whatever comes from there is from `to` now: every coffee, and the shots with them. */
  renameRoaster(from: string, to: string): Promise<CommandResult>;
  /** Its names, and what else is known about the beans. Its shots go by the new name too. */
  correct(id: CoffeeId, change: CoffeeChange): Promise<CommandResult>;
  remove(coffee: Coffee): Promise<CommandResult>;
  addBag(coffee: Coffee, bag: BagChange, finishes: Bag | undefined): Promise<CommandResult>;
  correctBag(id: BagId, change: BagChange): Promise<CommandResult>;
  useBag(coffee: CoffeeId, bag: BagId): void;
  finishBag(coffee: Coffee, bag: Bag): Promise<CommandResult>;
  /** After finishing a bag or removing a coffee, until the next shot or the next such change. */
  readonly undo: Undo | undefined;
  /** What's set now, as a recipe. */
  readonly current: CoffeeRecipe;
  /**
   * From now on, the coffee in the drink is made like this. In a drink with its own shot, that's only for that drink. What it gives back
   * puts the old recipe back. Without a coffee, it's the one in the drink. `dialedWith` is for values that were found with another
   * profile than the recipe's.
   */
  saveRecipe(recipe: CoffeeRecipe, kind: DrinkKind, more?: SavingMore): () => void;
  /**
   * The same for any coffee, and for every drink that has no shot of its own. The next drink with it is made like that. The profile is
   * the coffee's own from now on, or else it follows the drink.
   */
  changeRecipe(id: CoffeeId, recipe: CoffeeRecipe, profileFrom: "coffee" | "drink"): void;
  /** Brews with another profile. What the coffee needs with that one comes back, if anybody has saved it. */
  useProfile(profile: SavedProfile): Promise<CommandResult>;
  /** After a break. */
  backToUsual(): void;
}

/** A coffee's temperature is saved without its profile, so that comes with another one. */
function profileFor({ profile, temperature }: CoffeeRecipe): CoffeeRecipe["profile"] {
  const its = profile?.steps[0]?.temperature;
  const isOther = typeof its === "number" && temperature !== undefined && its !== temperature;
  return profile && isOther ? atTemperature(profile, temperature) : profile;
}

export function createShelf(station: Station, kitchen: Kitchen, drink: Drink): Shelf {
  const { shelf: notes } = kitchen;
  const { coffees } = station;
  const [undo, setUndo] = createSignal<Undo>();
  const note = (part: Partial<ShelfNotes>) => notes.change((now) => ({ ...now, ...part }));
  const find = (id: CoffeeId | undefined) => coffees.all?.find((coffee) => coffee.id === id);
  const all = createMemo(() => coffees.all && byRoaster(coffees.all));
  const naming = createNaming(station, kitchen);
  const fromShots = createFromShots(station, kitchen, naming);
  /** What's known about a coffee, saved or not. */
  const notesOn = (id: CoffeeId) => fromShots.added(notes.now, id);
  const everyKnown = () => [...(coffees.all ?? []), ...coffees.removed];
  const brewedLately = createMemo(() => (station.history.brewedLately ?? []).map(naming.coffeeOf));
  const mostBrewed = createMemo(() => mostOf(all() ?? [], brewedLately()));
  const chosen = createMemo(() => find(notes.now.chosen));
  const brewedFirst = createMemo(() => {
    const listed = (all() ?? []).filter(({ id }) => id !== chosen()?.id);
    const recently = recentOf(brewedLately().filter((coffee) => listed.some(({ id }) => id === coffee?.id)));
    const others = listed.filter((coffee) => !recently.some(({ id }) => id === coffee.id));
    return { recently, most: mostOf(others, brewedLately()) };
  });

  const unseenOf = ({ id, bags }: Coffee) => bags.find((bag) => bag.id === notes.now.unseenBags[id]);
  function bagsOf(coffee: Coffee): readonly Bag[] {
    const { id } = coffee;
    const unseen = unseenOf(coffee);
    const bags = coffee.bags.filter((bag) => bag !== unseen);
    const first = bags.find((bag) => bag.id === notes.now.bagInUse[id]) ?? bags[0];
    return first ? [first, ...bags.filter((bag) => bag !== first)] : [];
  }
  const bagFor = (coffee: Coffee): Bag | undefined => bagsOf(coffee)[0] ?? unseenOf(coffee);
  const see = (id: CoffeeId) =>
    notes.change((now) => {
      const { [id]: seen, ...others } = now.unseenBags;
      return seen === undefined ? now : { ...now, unseenBags: others };
    });
  let opening: CoffeeId | undefined;
  /** Decaid keeps a shot with a bag, and not with a coffee. So without an open one, it gets one that never runs out. */
  async function haveBag(id: CoffeeId): Promise<void> {
    if (opening === id) return;
    opening = id;
    try {
      // Another app, or another tablet, may have opened one meanwhile.
      await coffees.ask();
      const coffee = untrack(() => find(id));
      if (!coffee || coffee.bags.length > 0) return;
      const added = await coffees.addBag(id, {});
      if (added.type !== "added") return console.error("The coffee has no open bag, and got none:", added);
      notes.change((now) => ({ ...now, unseenBags: { ...now.unseenBags, [id]: added.id } }));
    } finally {
      opening = undefined;
    }
  }
  // Not whenever it has none, because every tablet that's open would add one at the same time.
  createEffect(
    createMemo(() => all() !== undefined && station.store.all !== undefined),
    (isKnown) => {
      const id = untrack(() => chosen()?.id);
      if (isKnown && id) void haveBag(id);
    },
  );
  const grinder = createMemo(() => grinderUsed(station.grinder.records, notes.now.grinder));
  const grindKey = () => keyOf(grinder());
  const [settledLater, setSettledLater] = createSignal<string>();
  const unsettled = () => station.grinder.records.find(({ changedElsewhere }) => changedElsewhere !== undefined);
  const changeIn = (record: GrinderRecord | undefined) =>
    record && JSON.stringify([record.id, record.changedElsewhere]);
  const usedIn = (id: CoffeeId, kind: DrinkKind) => usedProfile(notesOn(id), kitchen.drinks.now, id, kind);
  const recipeOf = (id: CoffeeId, using: OwnProfile | undefined = usedIn(id, drink.kind)) =>
    dialIn(notesOn(id), id, grindKey(), using);
  const titleOf = (profile: CoffeeRecipe["profile"]) => profile?.title ?? undefined;
  const titleIn = (id: CoffeeId | undefined, kind: DrinkKind) =>
    titleOf((id && notes.now.recipes[id] ? usedIn(id, kind) : profileOf(kitchen.drinks.now, kind))?.profile);
  const ownShot = (kind: DrinkKind, title: ProfileTitle | undefined): OwnShot => {
    const { shot, profile } = settingsOf(kitchen.drinks.now, kind);
    // Its temperature was meant for its own profile.
    return profile && titleOf(profile.profile) !== title ? { ...shot, temperature: undefined } : shot;
  };
  const hasOwn = (kind: DrinkKind | undefined) =>
    kind !== undefined && hasOwnShot(settingsOf(kitchen.drinks.now, kind).shot);
  /** Without a coffee, a profile of the drink's own makes it another shot too. */
  const isSpecial = (kind: DrinkKind | undefined) =>
    hasOwn(kind) ||
    (kind !== undefined && kind !== "espresso" && settingsOf(kitchen.drinks.now, kind).profile !== undefined);
  /** Only one that changes the shot. The rest is nothing to the machine until the milk or the water. */
  const shotStyle = createMemo(() => {
    const style = chosenStyle(kitchen.drinkStyles.now);
    return style && changesShot(style) ? style : undefined;
  });
  /** Whether what's in the machine isn't simply the coffee's. */
  const isMadeOtherwise = () => isSpecial(notes.now.madeFor) || notes.now.madeWith !== undefined;
  const forDrink = (recipe: CoffeeRecipe, kind: DrinkKind, style: Style | undefined, id?: CoffeeId): CoffeeRecipe =>
    styledShot(ofDrink(recipe, kind, id), style);
  function ofDrink(recipe: CoffeeRecipe, kind: DrinkKind, id: CoffeeId | undefined, using?: OwnProfile): CoffeeRecipe {
    if (!hasOwn(kind)) return recipe;
    const saved = id && notes.now.inDrinks[id]?.[kind];
    const own = saved ? saved.shot : undefined;
    const title = titleOf((using ? undefined : own?.profile?.profile) ?? recipe.profile);
    // What was found with another profile says nothing about this one.
    const isForThis = saved && (saved.dialedWith === undefined || saved.dialedWith === title);
    const its = using ? { ...own, profile: undefined, ...(isForThis ? {} : { temperature: undefined }) } : own;
    const made = withOwnShot(recipe, mergedShot(ownShot(kind, title), its));
    return { ...made, grind: (isForThis ? saved.grinds[grindKey()] : undefined) ?? recipe.grind };
  }
  const recipeFor = (id: CoffeeId, kind: DrinkKind, style: Style | undefined, using?: OwnProfile) => {
    const recipe = recipeOf(id, using ?? usedIn(id, kind));
    return recipe && styledShot(ofDrink(recipe, kind, id, using), style);
  };
  /** A profile that the drink has anyway doesn't become the coffee's own, or it wouldn't follow the drink any more. */
  function withRecipe(
    all: ShelfNotes,
    id: CoffeeId,
    recipe: CoffeeRecipe,
    kind: DrinkKind,
    dialedWith = titleOf(recipe.profile),
  ): ShelfNotes {
    return untrack(() => {
      const title = titleOf(recipe.profile);
      const isOwn = titleOf(all.recipes[id]?.profile) === title;
      const isDrinks = titleOf(profileOf(kitchen.drinks.now, kind)?.profile) === title;
      const own = isDrinks && !isOwn ? undefined : recipe.profile;
      return withDialIn(all, id, grindKey(), recipe, { own, dialedWith });
    });
  }
  /** One that nobody has made yet starts like another, but with the drink's profile. */
  function asDrinkMakes(recipe: CoffeeRecipe, kind: DrinkKind): CoffeeRecipe {
    const its = profileOf(kitchen.drinks.now, kind);
    if (!its || titleOf(its.profile) === titleOf(recipe.profile)) return recipe;
    return { ...recipe, profile: its.profile, temperature: its.temperature };
  }
  const guess = (id: CoffeeId) => guessGrind(notesOn(id).grinds, id, grindKey(), grinder()?.grinder.step ?? USUAL_STEP);
  const isNewToGrinder = (id: CoffeeId) =>
    notes.now.grinds[id]?.[grindKey()] === undefined && Object.keys(notes.now.grinds[id] ?? {}).length > 0;
  const current = (): CoffeeRecipe => {
    const { dose, targetYield, grind, temperature } = drink.recipe;
    const { profile, loaded } = station.machine ?? {};
    const before = profile?.isForDrinking === false ? kitchen.cleanings.now.recipe : loaded;
    return { dose, targetYield, grind, temperature, profile: before?.profile };
  };

  /** What's set now, without what the drink and its style have of their own. */
  function plain(): CoffeeRecipe {
    const { plain: before, chosen: id } = notes.now;
    if (!isMadeOtherwise() && !before) return current();
    return (id && recipeOf(id)) || before || current();
  }
  /** Puts it into the drink, made as its recipe says. */
  async function apply(id: CoffeeId, style: Style | undefined): Promise<void> {
    const recipe = recipeOf(id);
    const { kind } = drink;
    // Nobody has made it yet, so it's made like the last one.
    if (!recipe) {
      const before = plain();
      const now = asDrinkMakes(before, kind);
      const isMadeSo = now === before && !hasOwn(kind) && !style && !isMadeOtherwise();
      notes.change((all) => ({ ...withRecipe(all, id, now, kind), chosen: id, next: undefined }));
      return isMadeSo ? undefined : make(forDrink(now, kind, style, id), now.grind, kind, style);
    }
    notes.change((all) => ({ ...fromShots.added(all, id), chosen: id, next: undefined }));
    // The last coffee's grind would be wrong for sure.
    return make(forDrink(recipe, kind, style, id), guess(id), kind, style);
  }
  let picked: CoffeeId | undefined;
  /** The same, once it's known how it was made the last time. */
  async function pick(id: CoffeeId, style: Style | undefined): Promise<void> {
    picked = id;
    const turned = drink.recipe.collect();
    const looking = recipeOf(id) ? undefined : fromShots.look(id);
    if (looking) await looking;
    // Somebody was quicker, and chose another one.
    if (picked === id) await untrack(() => apply(id, style));
    // What was turned since then is meant for this coffee, and its settings may have landed on top of it.
    const kept = turned();
    if (picked === id && Object.keys(kept).length > 0) drink.recipe.change(kept);
  }
  /** What the machine was last asked to make, so that nothing asks for the same again. */
  let asked: string | undefined;
  /** Decaid can hear two that are sent at once in either order, so another one waits for this. */
  let lastMake: Promise<void> = Promise.resolve();
  const keyFor = (kind: DrinkKind, style: Style | undefined) => `${kind} ${style?.id ?? ""}`;
  async function make(...what: Parameters<typeof tellToMake>): Promise<void> {
    asked = keyFor(what[2], what[3]);
    setMakes((now) => now + 1);
    try {
      await (lastMake = tellToMake(...what));
    } finally {
      setMakes((now) => now - 1);
    }
  }
  async function tellToMake(
    recipe: CoffeeRecipe,
    otherwise: string | undefined,
    kind: DrinkKind,
    style: Style | undefined,
  ): Promise<void> {
    const made = { madeFor: kind, madeWith: style?.id };
    const isOtherwise = isSpecial(kind) || style !== undefined;
    const { dose, targetYield, temperature } = recipe;
    const profile = profileFor(recipe);
    const grind = recipe.grind ?? otherwise ?? null;
    if (profile && station.machine?.profile?.isForDrinking === false) {
      // The cleaning's own profile has to stay until it's done. This is what comes after it.
      kitchen.cleanings.change((now) => ({ ...now, recipe: { profile, targetYield, dose, grind } }));
      note(made);
      return;
    }
    const result = profile
      ? await station.machine?.load({ profile, targetYield, dose, grind })
      : await station.machine?.changeRecipe({
          dose,
          targetYield,
          ...(temperature === undefined ? {} : { temperature }),
          grind,
        });
    if (result?.type === "done") {
      note({ ...made, ...(isOtherwise ? {} : { plain: undefined }) });
      drink.recipe.settle();
    } else console.error("The machine didn't take the coffee's recipe:", result);
  }

  /** Until the machine has it, what's set is still the last one's, and nobody changed that. */
  const [makes, setMakes] = createSignal(0);
  createEffect(
    createMemo(() => {
      const { chosen: id } = notes.now;
      if (makes() > 0 || !id) return undefined;
      const recipe = recipeWith(id, current().profile);
      if (!recipe) return undefined;
      const { dose, targetYield, grind, temperature } = recipe;
      return { dose, targetYield, grind, temperature };
    }),
    (saved) => drink.recipe.compareWith(saved),
  );
  const isChanged = () => FIELDS.some((field) => drink.recipe.was(field) !== undefined);

  /**
   * How it's made in this drink with a profile that may not be the saved one. If nobody has dialed it in with that, nobody has said
   * how hot either, because every profile has a temperature of its own.
   */
  function recipeWith(id: CoffeeId, profile: CoffeeRecipe["profile"]): CoffeeRecipe | undefined {
    const saved = recipeFor(id, drink.kind, shotStyle());
    if (!profile || !saved?.profile || titleOf(profile) === titleOf(saved.profile)) return saved;
    return recipeFor(id, drink.kind, shotStyle(), { profile, temperature: undefined });
  }
  /** For the drink that's chosen now, if its shot or the last one's isn't simply the coffee's. */
  async function makeForDrink(): Promise<void> {
    const { kind } = drink;
    const { chosen: id } = notes.now;
    if (id && recipeOf(id)) return apply(id, shotStyle());
    const recipe = plain();
    // Kept, because the way back has to be there after a restart too.
    if (!isMadeOtherwise()) note({ plain: recipe });
    const style = shotStyle();
    return make(forDrink(asDrinkMakes(recipe, kind), kind, style), recipe.grind, kind, style);
  }
  /** The same, for another style. What somebody turned lies on top of any style, so it stays, unless one of them changes that too. */
  async function makeForStyle(): Promise<void> {
    const { recipe } = drink;
    const { madeWith } = notes.now;
    const before = styleOf(kitchen.drinkStyles.now, madeWith);
    // Nobody knows any more what a removed one had changed, so then it can have been all that a style can change.
    const isGone = madeWith !== undefined && !before;
    const isTouched = (field: RecipeField) => {
      const key = STYLE_KEY_OF[field];
      return key !== undefined && (isGone || [shotStyle(), before].some((style) => style?.changes[key] !== undefined));
    };
    const kept = Object.fromEntries(
      FIELDS.filter((field) => recipe.was(field) !== undefined && !isTouched(field)).map((f) => [f, recipe[f]]),
    );
    await makeForDrink();
    if (Object.keys(kept).length > 0) recipe.change(kept);
  }
  async function makeLike(id: CoffeeId | undefined, { profile, ...values }: ShotLike): Promise<void> {
    await lastMake;
    if (id) await untrack(() => pick(id, shotStyle()));
    const isOther = profile !== undefined && titleOf(profile) !== untrack(() => titleOf(current().profile));
    if (isOther) {
      const { dose, targetYield, grind } = values;
      const result = await untrack(() => station.machine)?.load({ profile, targetYield, dose, grind });
      if (result?.type === "done") drink.recipe.settle();
      else console.error("The machine didn't take the earlier shot's profile:", result);
    }
    const known = FIELDS.filter((field) => values[field] !== undefined);
    drink.recipe.change(Object.fromEntries(known.map((field) => [field, values[field]])));
  }
  function changeRecipe(id: CoffeeId, recipe: CoffeeRecipe, profileFrom: "coffee" | "drink"): void {
    const old = recipeOf(id);
    // Whatever else was turned for this drink has nothing to do with this.
    const turned = FIELDS.filter((field) => drink.recipe.was(field) !== undefined && old?.[field] === recipe[field]);
    const kept: Partial<Making> = Object.fromEntries(turned.map((field) => [field, drink.recipe[field]]));
    const { profile } = recipe;
    const its = { own: profileFrom === "coffee" ? profile : undefined, dialedWith: titleOf(profile) };
    const key = grindKey();
    notes.change((now) => withDialIn(fromShots.added(now, id), id, key, recipe, its));
    if (id !== notes.now.chosen) return;
    if (drink.shot === undefined) setAgain(kept);
    else if (!notes.now.next) note({ next: id });
  }
  const needsOther = () => {
    const { madeFor } = notes.now;
    return drink.kind !== madeFor && isOtherShot(madeFor);
  };
  /** Whether this drink's shot isn't made like that one's. */
  function isOtherShot(than: DrinkKind | undefined): boolean {
    if (hasOwn(drink.kind) || hasOwn(than)) return true;
    const { chosen: id } = notes.now;
    // Before anything was made here, it was an espresso as far as anybody knows.
    return titleIn(id, drink.kind) !== titleIn(id, than ?? "espresso");
  }
  // The first time, no drink has a profile yet. It's a value like any other after that.
  createEffect(
    createMemo(() => {
      const isMissing = kitchen.drinks.now.of.espresso.profile === undefined;
      return station.store.all !== undefined && isMissing ? firstProfile(notes.now) : undefined;
    }),
    (profile) => {
      if (!profile) return;
      kitchen.drinks.change((now) => withDrink(now, "espresso", { profile: asOwn(profile) }));
      notes.change((now) => followingDrinks(now, profile.title));
    },
  );
  /** With what somebody has turned since, which stays. */
  const [again, setAgain] = createSignal<Partial<Making>>({}, { equals: false });
  // An effect, because Solid applies what somebody just changed a moment later.
  createEffect(
    again,
    (kept) => {
      if (untrack(() => drink.shot) !== undefined) return;
      void untrack(makeForDrink).then(() => {
        if (Object.keys(kept).length > 0) drink.recipe.change(kept);
      });
    },
    { defer: true },
  );
  createEffect(
    createMemo(() => {
      const isBefore = drink.stage === "setup" || drink.stage === "brew";
      const isKnown = station.store.all !== undefined && station.machine?.recipe !== undefined;
      const isOtherStyle = shotStyle()?.id !== notes.now.madeWith;
      return isBefore && isKnown && (needsOther() || isOtherStyle) ? keyFor(drink.kind, shotStyle()) : undefined;
    }),
    (wanted) => {
      if (wanted === undefined) asked = undefined;
      else if (wanted !== asked) void untrack(() => (needsOther() ? makeForDrink() : makeForStyle()));
    },
  );
  // What nobody saved stays for more of the same drink, so that one can dial in. Another drink begins with what's saved.
  createEffect(
    () => drink.became,
    (became) => {
      if (!became) return;
      untrack(() => {
        // Those with their own shot are made again anyway.
        if (drink.shot === undefined && isChanged() && !isOtherShot(became.from)) void makeForDrink();
      });
    },
  );
  createEffect(
    () => (drink.shot === undefined ? notes.now.next : undefined),
    (next) => {
      if (next) untrack(() => void pick(next, shotStyle()));
    },
  );
  /** Without one, what Decaid has may be another skin's, so that stays. Only one that was removed here has to go. */
  const [isGone, setIsGone] = createSignal(false);
  const [hasNoGrinder, setHasNoGrinder] = createSignal(false);
  const inDrink = createMemo((): BrewsWith | undefined => {
    const now = chosen();
    const used = grinder();
    const coffee = now
      ? { id: now.id, name: now.name, roaster: now.roaster, bagId: bagFor(now)?.id }
      : isGone()
        ? null
        : undefined;
    const itsGrinder = used
      ? { id: used.grinder.id, name: makeOf(used.grinder), burrs: burrsText(used.burrs), burrsId: used.burrs.id }
      : hasNoGrinder()
        ? null
        : undefined;
    if (coffee === undefined && itsGrinder === undefined) return undefined;
    return {
      ...(coffee === undefined ? {} : { coffee }),
      ...(itsGrinder === undefined ? {} : { grinder: itsGrinder }),
    };
  });
  createTelling(
    station,
    inDrink,
    async (what) => (await untrack(() => station.machine)?.brewWith(what)) ?? { type: "unreachable" },
  );

  let counted = untrack(() => station.shots.latest?.number ?? 0);
  createEffect(
    () => station.shots.latest,
    (shot) => {
      if (!shot || shot.number <= counted) return;
      setUndo(undefined);
      if (shot.phase !== "over") return;
      counted = shot.number;
      const grind = shot.recipe?.grind;
      if (grind !== undefined) {
        const { key, id } = untrack(() => ({ key: grindKey(), id: chosen()?.id }));
        notes.change((now) => ({
          ...now,
          grinderAt: { ...now.grinderAt, [key]: grind },
          // The first time on this grinder, there's no recipe for it to keep.
          grinds: id ? { ...now.grinds, [id]: { [key]: grind, ...now.grinds[id] } } : now.grinds,
        }));
      }
      const { coffee, bag, counts } = untrack(() => {
        const now = chosen();
        return { coffee: now?.id, bag: now && bagFor(now), counts: notes.now.countsBags };
      });
      if (!bag || !coffee) return;
      if (untrack(() => notes.now.unseenBags[coffee]) === bag.id) see(coffee);
      notes.change((now) => (now.freshBag === bag.id ? { ...now, freshBag: undefined } : now));
      if (!counts || !shot.recipe?.dose || !shot.id) return;
      void coffees.takeFrom(bag.id, shot.recipe.dose, shot.id).then((result) => {
        if (result.type !== "done") console.error("The dose didn't come off the bag:", result);
      });
    },
  );

  return {
    get all() {
      return all();
    },
    get mostBrewed() {
      return mostBrewed();
    },
    get brewedFirst() {
      return brewedFirst();
    },
    get chosen() {
      return chosen();
    },
    get next() {
      return find(notes.now.next);
    },
    get usual() {
      return find(notes.now.usual);
    },
    naming,
    nameOf({ id, name, roaster }) {
      const hasTwin = coffees.all?.some((other) => other.id !== id && isSameName(other.name, name));
      return hasTwin && roaster ? `${name}, ${roaster}` : name;
    },
    recipeOf,
    ownProfileOf: (id) => notesOn(id).recipes[id]?.profile,
    recipeFor,
    makeAgain: () => setAgain({}),
    async makeLike(id, values) {
      if (id) void haveBag(id);
      await makeLike(id, values);
    },
    bagsOf,
    bagFor,
    get tooLittle() {
      const now = chosen();
      const left = now && bagsOf(now)[0]?.left;
      return notes.now.countsBags && left !== undefined && left < drink.recipe.dose ? left : undefined;
    },
    get hasNoBag() {
      const now = chosen();
      return notes.now.countsBags && now !== undefined && bagsOf(now).length === 0;
    },
    get isBagFresh() {
      const now = chosen();
      const bag = now && bagsOf(now)[0];
      return bag !== undefined && notes.now.freshBag === bag.id;
    },
    get grinder() {
      return grinder();
    },
    get grindKey() {
      return grindKey();
    },
    async useGrinder(id, burrs) {
      const { before, record } = untrack(() => ({
        before: grinder(),
        record: station.grinder.records.find((each) => each.id === id),
      }));
      if (record && record.burrsIn !== burrs) {
        const result = await station.grinder.change(id, { ...record, burrsIn: burrs });
        if (result.type !== "done") return result;
      }
      if (!before) {
        // All that was ground before had to be on this one.
        notes.change((now) => ({ ...now, ...copyGrinds(now, WITHOUT_GRINDER, burrs), grinder: id }));
        return { type: "done" };
      }
      if (before.grinder.id === id && before.burrs.id === burrs) return { type: "done" };
      const grind = untrack(() => {
        const { chosen: coffee, grinds, grinderAt } = notes.now;
        const step = record?.step ?? USUAL_STEP;
        const inDrink = coffee && hasOwn(drink.kind) ? notes.now.inDrinks[coffee]?.[drink.kind] : undefined;
        return coffee
          ? (inDrink?.grinds[burrs] ?? grinds[coffee]?.[burrs] ?? guessGrind(grinds, coffee, burrs, step))
          : grinderAt[burrs];
      });
      note({ grinder: id });
      const result = (await station.machine?.changeRecipe({ grind: grind ?? null })) ?? { type: "unreachable" };
      if (result.type === "done") drink.recipe.settle(["grind"]);
      return result;
    },
    async removeGrinder(id) {
      const used = untrack(grinder);
      const result = await station.grinder.remove(id);
      if (result.type === "done" && used?.grinder.id === id) {
        setHasNoGrinder(true);
        notes.change((now) => ({ ...now, ...copyGrinds(now, used.burrs.id, WITHOUT_GRINDER), grinder: undefined }));
      }
      return result;
    },
    get unsettled() {
      return unsettled();
    },
    get asksToSettle() {
      const change = changeIn(unsettled());
      return change !== undefined && change !== settledLater();
    },
    settleLater: () => setSettledLater(untrack(() => changeIn(unsettled()))),
    get isNewToGrinder() {
      const now = chosen();
      return now !== undefined && isNewToGrinder(now.id);
    },
    get guessedGrind() {
      const now = chosen();
      return now && guess(now.id);
    },
    get isGrinderUnknown() {
      const now = chosen();
      return grinder() !== undefined && now !== undefined && isGrinderUnknown(notes.now.grinds[now.id] ?? {});
    },
    get grinderWasAt() {
      const { grind } = drink.recipe;
      const grinderAt = notes.now.grinderAt[grindKey()];
      const isElsewhere = grind !== undefined && grind !== grinderAt && drink.recipe.was("grind") === undefined;
      return isElsewhere ? grinderAt : undefined;
    },
    get countsBags() {
      return notes.now.countsBags;
    },
    countBags: (countsBags) => note({ countsBags }),
    choose: (id) =>
      untrack(() => {
        if (drink.shot === undefined) void pick(id, shotStyle());
        else note({ next: id === notes.now.chosen ? undefined : id });
        void haveBag(id);
      }),
    makeUsual: (usual) => note({ usual }),
    isTaken: ({ name, roaster }, besides) =>
      coffees.all?.some(
        (each) => each.id !== besides && isSameName(each.name, name) && isSameName(each.roaster, roaster),
      ) ?? false,
    async add(coffee, bag, like) {
      const { recipe, own } = untrack(() => ({
        recipe: (like && recipeOf(like)) || asDrinkMakes(plain(), drink.kind),
        own: like && notesOn(like).recipes[like]?.profile,
      }));
      const added = await coffees.add(coffee);
      if (added.type !== "added") return added;
      const { id } = added;
      const its = { own, dialedWith: untrack(() => titleOf(recipe.profile)) };
      const key = untrack(grindKey);
      notes.change((now) => ({ ...withDialIn(now, id, key, recipe, its), usual: now.usual ?? id }));
      // Without a weight too, because whoever left that out has seen the question.
      const itsBag = await coffees.addBag(id, bag);
      // The coffee is there, and its page says that it has no bag, with a button for one.
      if (itsBag.type !== "added") console.error("The coffee's bag wasn't added:", itsBag);
      // There's nothing else to make a drink with.
      if (untrack(() => chosen()) === undefined) untrack(() => void apply(id, shotStyle()));
      return added;
    },
    async renameRoaster(from, to) {
      const known = untrack(everyKnown);
      const results = await Promise.all(
        known.filter(isOfEither(from, to)).map(({ id }) => coffees.change(id, { roaster: to.trim() })),
      );
      // Not before all of them have it, or those that don't would lose their shots. Doing it again does the rest.
      const failed = results.find(({ type }) => type !== "done");
      if (failed) return failed;
      kitchen.renames.change((now) => withRoaster(now, known, from, to));
      return { type: "done" };
    },
    async correct(id, change) {
      const known = untrack(everyKnown);
      const before = known.find((each) => each.id === id);
      const result = await coffees.change(id, change);
      if (result.type !== "done" || !before) return result;
      const { roaster = before.roaster, name = before.name } = change;
      // The roaster's only coffee, so it's the roaster that has another name. With others, this one was only under the wrong one.
      const isRoasters = !known.some((each) => each.id !== id && isSameName(each.roaster, before.roaster));
      kitchen.renames.change((now) => {
        const its = roaster !== before.roaster && isRoasters ? withRoaster(now, known, before.roaster, roaster) : now;
        return name === before.name ? its : withCoffee(its, roaster, before.name, name);
      });
      return result;
    },
    async remove(coffee) {
      const before = untrack(() => notes.now);
      const { id } = coffee;
      const result = await coffees.remove(id);
      if (result.type !== "done") return result;
      const other = <T extends CoffeeId | undefined>(now: T) => (now === id ? undefined : now);
      if (before.chosen === id) setIsGone(true);
      note({ chosen: other(before.chosen), next: other(before.next), usual: other(before.usual) });
      setUndo({
        text: `Removed ${coffee.name}.`,
        run() {
          setUndo(undefined);
          void coffees.restore(id);
          // Only where nobody has chosen another meanwhile.
          notes.change((now) => ({
            ...now,
            chosen: now.chosen ?? (before.chosen === id ? id : undefined),
            next: now.next ?? (before.next === id ? id : undefined),
            usual: now.usual ?? (before.usual === id ? id : undefined),
          }));
        },
      });
      return result;
    },
    async addBag(coffee, bag, finishes) {
      // One that nobody has seen becomes this one, or it would show up beside it one day.
      const unseen = untrack(() => unseenOf(coffee));
      const added: Added<BagId> = unseen
        ? toAddedAs(unseen.id, await coffees.changeBag(unseen.id, { ...bag, left: bag.size ?? null }))
        : await coffees.addBag(coffee.id, bag);
      if (added.type !== "added") return added;
      if (unseen) see(coffee.id);
      setUndo(undefined);
      const { id } = added;
      notes.change((now) => ({ ...now, freshBag: id, bagInUse: { ...now.bagInUse, [coffee.id]: id } }));
      return finishes ? coffees.changeBag(finishes.id, { isFinished: true }) : { type: "done" };
    },
    async correctBag(id, change) {
      setUndo(undefined);
      return coffees.changeBag(id, change);
    },
    useBag: (coffee, bag) => notes.change((now) => ({ ...now, bagInUse: { ...now.bagInUse, [coffee]: bag } })),
    async finishBag(coffee, bag) {
      const inUse = untrack(() => notes.now.bagInUse[coffee.id]);
      const result = await coffees.changeBag(bag.id, { isFinished: true });
      if (result.type !== "done") return result;
      if (untrack(() => chosen()?.id) === coffee.id) void haveBag(coffee.id);
      const left = bag.left
        ? `, ${createUnits(() => kitchen.preferences.now.units).written("heap", bag.left)} left`
        : "";
      setUndo({
        text: `Finished a bag of ${coffee.name}${left}.`,
        run() {
          setUndo(undefined);
          void coffees.changeBag(bag.id, { isFinished: false });
          if (inUse) notes.change((now) => ({ ...now, bagInUse: { ...now.bagInUse, [coffee.id]: inUse } }));
        },
      });
      return result;
    },
    get undo() {
      return undo();
    },
    get current() {
      return current();
    },
    saveRecipe(recipe, kind, { coffee, dialedWith = titleOf(recipe.profile) } = {}) {
      const { id, key, under } = untrack(() => {
        const id = coffee ?? notes.now.chosen;
        const its = id && recipeOf(id, usedIn(id, kind));
        const own = ownShot(kind, titleOf(recipe.profile));
        return { id, key: grindKey(), under: its && hasOwn(kind) ? withOwnShot(its, own) : undefined };
      });
      if (!id) return () => undefined;
      const before = untrack(() => notes.now);
      const putBack = () =>
        notes.change((now) => ({
          ...now,
          recipes: { ...now.recipes, [id]: before.recipes[id] ?? now.recipes[id] },
          grinds: { ...now.grinds, [id]: before.grinds[id] ?? {} },
          dialIns: { ...now.dialIns, [id]: before.dialIns[id] ?? {} },
          inDrinks: { ...now.inDrinks, [id]: before.inDrinks[id] ?? {} },
        }));
      if (!under) {
        notes.change((now) => withRecipe(now, id, recipe, kind, dialedWith));
        return putBack;
      }
      const shot = differenceFrom(under, recipe);
      notes.change((now) => {
        const old = now.inDrinks[id]?.[kind];
        const isSame = old?.dialedWith === undefined || old.dialedWith === dialedWith;
        const grinds = { ...(isSame ? old?.grinds : {}), ...(recipe.grind ? { [key]: recipe.grind } : {}) };
        const its = { ...now.inDrinks[id], [kind]: { shot, grinds, dialedWith } };
        return { ...now, inDrinks: { ...now.inDrinks, [id]: its } };
      });
      return putBack;
    },
    changeRecipe: (...what) => untrack(() => changeRecipe(...what)),
    async useProfile({ id, title, temperature: itsTemperature }) {
      const before = untrack(() => titleOf(current().profile));
      const result = await station.profiles.use(id);
      if (result.type !== "done") return result;
      const { recipe, turned, brewsAt, isDialed } = untrack(() => {
        const { chosen: coffee } = notes.now;
        const style = shotStyle();
        const whole = station.profiles.whole(id);
        const isSaved = coffee && titleIn(coffee, drink.kind) === title;
        const using = whole && !isSaved ? { profile: whole, temperature: undefined } : undefined;
        return {
          recipe: coffee && recipeFor(coffee, drink.kind, style, using),
          turned: drink.recipe,
          brewsAt: style?.changes.brewTemperature,
          isDialed: coffee !== undefined && isDialedIn(notes.now, coffee, title),
        };
      });
      // Every profile comes with a yield and a temperature, which are only somebody's guess at any coffee.
      if (recipe) {
        // What the coffee needs with this profile, if anybody knows. What was turned for the one before has nothing to do with it.
        const isBack = isDialed && before !== title;
        const { dose } = isBack ? recipe : turned;
        // A style is on top of any profile.
        const styled =
          brewsAt && itsTemperature !== undefined ? tweaked("brewTemperature", itsTemperature, brewsAt) : undefined;
        const temperature = isDialed ? (recipe.temperature ?? styled) : styled;
        const values = (await untrack(() => station.machine)?.changeRecipe({
          targetYield: within(YIELDS, dose * (recipe.targetYield / recipe.dose)),
          ...(temperature === undefined ? {} : { temperature }),
          ...(isBack ? { dose, ...(recipe.grind === undefined ? {} : { grind: recipe.grind }) } : {}),
        })) ?? { type: "unreachable" };
        if (values.type !== "done") return values;
        if (isBack) drink.recipe.settle(["dose", "grind"]);
      }
      drink.recipe.settle(["temperature", "targetYield"]);
      return result;
    },
    backToUsual() {
      untrack(() => {
        const usual = find(notes.now.usual)?.id;
        const { chosen: now, next } = notes.now;
        const hadStyle = shotStyle() !== undefined;
        kitchen.drinkStyles.change((styles) => ({ ...styles, chosen: undefined }));
        if (usual) note({ next: undefined });
        else if (next) return;
        const id = usual ?? now;
        // What nobody saved is gone after a break.
        // Said here, because Solid takes the style off a moment later.
        if (id && (id !== now || hadStyle || isChanged())) void apply(id, undefined);
        if (id) void haveBag(id);
      });
    },
  };
}

const toAddedAs = <Id>(id: Id, result: CommandResult): Added<Id> =>
  result.type === "done" ? { type: "added", id } : result;

export const ShelfContext = createContext<Shelf>();
export const useShelf = (): Shelf => useContext(ShelfContext);
