// The coffees that somebody has, and which one is in the drink.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { CoffeeRecipe, ShelfNotes } from "../kitchen/shelf-notes.ts";
import type { Added, Bag, BagChange, BagId, Coffee, CoffeeId, CoffeeNames } from "../station/coffees.ts";
import type { CommandResult } from "../station/command.ts";
import type { CoffeeInUse } from "../station/machine.ts";
import type { Station } from "../station/station.ts";
import type { Drink } from "./drink.ts";
import { createTelling } from "./tell-machine.ts";

export interface Undo {
  /** What was done, such as "Finished a bag of Huila, 162g left." */
  readonly text: string;
  run(): void;
}

export interface Shelf {
  /** `undefined` until Decaid has said. */
  readonly all: readonly Coffee[] | undefined;
  readonly chosen: Coffee | undefined;
  readonly next: Coffee | undefined;
  readonly usual: Coffee | undefined;
  /** With the roaster too if another coffee has the same name: "Huila, Harbor". */
  nameOf(coffee: Coffee): string;
  recipeOf(id: CoffeeId): CoffeeRecipe | undefined;
  /** With the one in use first. */
  bagsOf(coffee: Coffee): readonly Bag[];
  /** What's left in the bag in use, if that's less than a dose. */
  readonly tooLittle: number | undefined;
  /** Whether nobody has made a shot from the bag in use yet, so that the grind may be off. */
  readonly isBagFresh: boolean;
  /** Where the grinder was left, if this drink needs it somewhere else and nobody turned a dial for that. */
  readonly grinderWasAt: string | undefined;
  readonly countsBags: boolean;
  countBags(counts: boolean): void;
  /** For this drink, or for the next one if this one's shot is pulled. */
  choose(id: CoffeeId): void;
  makeUsual(id: CoffeeId): void;
  isTaken(names: CoffeeNames, besides?: CoffeeId): boolean;
  /** Its recipe starts as that of `like`, or as what's set now. */
  add(names: CoffeeNames, bag: BagChange, like: CoffeeId | undefined): Promise<Added<CoffeeId>>;
  rename(id: CoffeeId, names: CoffeeNames): Promise<CommandResult>;
  remove(coffee: Coffee): Promise<CommandResult>;
  addBag(coffee: Coffee, bag: BagChange, finishes: Bag | undefined): Promise<CommandResult>;
  correctBag(id: BagId, change: BagChange): Promise<CommandResult>;
  useBag(coffee: CoffeeId, bag: BagId): void;
  finishBag(coffee: Coffee, bag: Bag): Promise<CommandResult>;
  /** After finishing a bag or removing a coffee, until the next shot or the next such change. */
  readonly undo: Undo | undefined;
  /** What's set now, as a recipe. */
  readonly current: CoffeeRecipe;
  /** From now on, the coffee in the drink is made like this. */
  saveRecipe(recipe: CoffeeRecipe): void;
  /** After a break. */
  backToUsual(): void;
}

export function createShelf(station: Station, kitchen: Kitchen, drink: Drink): Shelf {
  const { shelf: notes } = kitchen;
  const { coffees } = station;
  const [undo, setUndo] = createSignal<Undo>();
  const note = (part: Partial<ShelfNotes>) => notes.change((now) => ({ ...now, ...part }));
  const find = (id: CoffeeId | undefined) => coffees.all?.find((coffee) => coffee.id === id);
  const chosen = createMemo(() => find(notes.now.chosen));

  function bagsOf({ id, bags }: Coffee): readonly Bag[] {
    const first = bags.find((bag) => bag.id === notes.now.bagInUse[id]) ?? bags[0];
    return first ? [first, ...bags.filter((bag) => bag !== first)] : [];
  }
  const current = (): CoffeeRecipe => {
    const { dose, targetYield, grind, temperature } = drink.recipe;
    const { profile, loaded } = station.machine ?? {};
    const before = profile?.isForDrinking === false ? kitchen.cleanings.now.recipe : loaded;
    return { dose, targetYield, grind, temperature, profile: before?.profile };
  };

  /** Puts it into the drink, made as its recipe says. */
  async function apply(id: CoffeeId): Promise<void> {
    const recipe = notes.now.recipes[id];
    note({ chosen: id, next: undefined });
    // One from another skin has none yet, so it's made like the last one.
    if (!recipe) {
      const now = current();
      return notes.change((all) => ({ ...all, recipes: { ...all.recipes, [id]: now } }));
    }
    const { dose, grind, targetYield, temperature, profile } = recipe;
    if (profile && station.machine?.profile?.isForDrinking === false) {
      // The cleaning's own profile has to stay until it's done. This is what comes after it.
      kitchen.cleanings.change((now) => ({ ...now, recipe: { profile, targetYield, dose, grind } }));
      return;
    }
    const result = profile
      ? await station.machine?.load({ profile, targetYield, dose, grind })
      : await station.machine?.changeRecipe({
          dose,
          targetYield,
          ...(grind === undefined ? {} : { grind }),
          ...(temperature === undefined ? {} : { temperature }),
        });
    if (result?.type === "done") drink.recipe.settle();
    else console.error("The machine didn't take the coffee's recipe:", result);
  }

  createEffect(
    () => (drink.shot === undefined ? notes.now.next : undefined),
    (next) => {
      if (next) untrack(() => void apply(next));
    },
  );
  /** Without one, what Decaid has may be another skin's, so that stays. Only one that was removed here has to go. */
  const [isGone, setIsGone] = createSignal(false);
  const inDrink = createMemo((): { readonly coffee: CoffeeInUse | null } | undefined => {
    const now = chosen();
    if (!now) return isGone() ? { coffee: null } : undefined;
    return { coffee: { id: now.id, name: now.name, roaster: now.roaster, bagId: bagsOf(now)[0]?.id } };
  });
  createTelling(
    station,
    inDrink,
    async ({ coffee }) =>
      (await untrack(() => station.machine)?.useCoffee(coffee ?? undefined)) ?? { type: "unreachable" },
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
      if (grind !== undefined) note({ grinderAt: grind });
      const { bag, counts } = untrack(() => {
        const now = chosen();
        return { bag: now && bagsOf(now)[0], counts: notes.now.countsBags };
      });
      if (!bag) return;
      notes.change((now) => (now.freshBag === bag.id ? { ...now, freshBag: undefined } : now));
      if (!counts || !shot.recipe?.dose || !shot.id) return;
      void coffees.takeFrom(bag.id, shot.recipe.dose, shot.id).then((result) => {
        if (result.type !== "done") console.error("The dose didn't come off the bag:", result);
      });
    },
  );

  const isSame = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  return {
    get all() {
      return coffees.all;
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
    nameOf({ id, name, roaster }) {
      const hasTwin = coffees.all?.some((other) => other.id !== id && isSame(other.name, name));
      return hasTwin && roaster ? `${name}, ${roaster}` : name;
    },
    recipeOf: (id) => notes.now.recipes[id],
    bagsOf,
    get tooLittle() {
      const now = chosen();
      const left = now && bagsOf(now)[0]?.left;
      return notes.now.countsBags && left !== undefined && left < drink.recipe.dose ? left : undefined;
    },
    get isBagFresh() {
      const now = chosen();
      const bag = now && bagsOf(now)[0];
      return bag !== undefined && notes.now.freshBag === bag.id;
    },
    get grinderWasAt() {
      const { grind } = drink.recipe;
      const { grinderAt } = notes.now;
      const isElsewhere = grind !== undefined && grind !== grinderAt && drink.recipe.was("grind") === undefined;
      return isElsewhere ? grinderAt : undefined;
    },
    get countsBags() {
      return notes.now.countsBags;
    },
    countBags: (countsBags) => note({ countsBags }),
    choose: (id) =>
      untrack(() => {
        if (drink.shot === undefined) void apply(id);
        else note({ next: id === notes.now.chosen ? undefined : id });
      }),
    makeUsual: (usual) => note({ usual }),
    isTaken: ({ name, roaster }, besides) =>
      coffees.all?.some((each) => each.id !== besides && isSame(each.name, name) && isSame(each.roaster, roaster)) ??
      false,
    async add(names, bag, like) {
      const recipe = untrack(() => (like && notes.now.recipes[like]) || current());
      const added = await coffees.add(names);
      if (added.type !== "added") return added;
      const { id } = added;
      notes.change((now) => ({ ...now, usual: now.usual ?? id, recipes: { ...now.recipes, [id]: recipe } }));
      if (bag.size || bag.roastedAt) {
        const itsBag = await coffees.addBag(id, bag);
        // The coffee is there, and its page says that it has no bag, with a button for one.
        if (itsBag.type !== "added") console.error("The coffee's bag wasn't added:", itsBag);
      }
      // There's nothing else to make a drink with.
      if (untrack(() => chosen()) === undefined) untrack(() => void apply(id));
      return added;
    },
    rename: (id, names) => coffees.change(id, names),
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
      const added = await coffees.addBag(coffee.id, bag);
      if (added.type !== "added") return added;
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
      const left = bag.left ? `, ${Math.round(bag.left)}g left` : "";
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
    saveRecipe(recipe) {
      const id = untrack(() => notes.now.chosen);
      if (id) notes.change((now) => ({ ...now, recipes: { ...now.recipes, [id]: recipe } }));
    },
    backToUsual() {
      const { usual, now } = untrack(() => ({ usual: find(notes.now.usual), now: notes.now.chosen }));
      if (!usual) return;
      note({ next: undefined });
      if (usual.id !== now) untrack(() => void apply(usual.id));
    },
  };
}

export const ShelfContext = createContext<Shelf>();
export const useShelf = (): Shelf => useContext(ShelfContext);
