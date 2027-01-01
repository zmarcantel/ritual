import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { likeOrNot, settingsOf, type DrinkKind } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { RecipeToShare, RecipeValues, SharedRecipe, SharedRecipeId } from "../station/shared-recipes.ts";
import { aGrinder } from "../../test/grinders.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createSharing, SHARE_AFTER_MS, type Sharing } from "./sharing.ts";
import { createShelf, type Shelf } from "./shelf.ts";

const coffee = (name: string): Coffee => ({
  id: name as CoffeeId,
  name,
  roaster: "Northside",
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags: [],
  finished: undefined,
  look: undefined,
});
const HUILA = coffee("Huila");
const KIENI = coffee("Kieni");
const PROFILE = {
  title: "A profile",
  steps: [{ name: "one", temperature: 93 }],
} as unknown as LoadedProfile["profile"];
const RECIPE = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93, profile: PROFILE };

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let sharing: Sharing;
let dispose: () => void;
/** What's in the list that skins share. */
let list: SharedRecipe[];
beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers();
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] }, store: { all: {} } });
  list = [];
  station.commands.askRecipes.mockImplementation(async () => list);
  station.commands.saveRecipe.mockImplementation(async (recipe: RecipeToShare) => {
    list = [...list.filter(({ id }) => id !== recipe.id), { ...recipe, savedAt: 0, isChangedElsewhere: false }];
    return { type: "done" };
  });
  station.commands.removeRecipe.mockImplementation(async (id) => {
    list = list.filter((recipe) => recipe.id !== id);
    return { type: "done" };
  });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
    sharing = createSharing(station, kitchen, shelf, drink);
  });
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.saveRecipe(RECIPE, "espresso"));
  await act(() => shelf.saveRecipe({ ...RECIPE, dose: 20, targetYield: 40 }, "espresso", { coffee: KIENI.id }));
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function act(what: () => unknown) {
  what();
  for (let time = 0; time < 3; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(SHARE_AFTER_MS);
  }
}
const like = (kind: DrinkKind) => act(() => kitchen.drinks.change((now) => likeOrNot(now, kind)));
const inList = () => list.map(({ name, values }) => [name, values.coffee?.name, values.dose, values.targetYield]);
/** As another app does it. */
const changeThere = (part: Partial<RecipeValues>) => {
  list = list.map((recipe) => ({ ...recipe, values: { ...recipe.values, ...part }, isChangedElsewhere: true }));
};
const lookAgain = () => act(() => document.dispatchEvent(new Event("visibilitychange")));

test("each favorite drink has a recipe, always with the coffee that's in use", async () => {
  expect(list).toEqual([]);
  await like("flatWhite");
  await like("lungo");
  expect(inList()).toEqual([
    ["Flat White", "Huila", 18, 36],
    ["Lungo", "Huila", 18, 54],
  ]);
  expect(list[0]?.values.steam?.seconds).toBe(drink.milk.time);
  expect(list[1]?.values.steam).toBeUndefined();

  const times = station.commands.saveRecipe.mock.calls.length;
  await lookAgain();
  expect(station.commands.saveRecipe).toHaveBeenCalledTimes(times);

  await act(() => shelf.choose(KIENI.id));
  expect(inList()).toEqual([
    ["Flat White", "Kieni", 20, 40],
    ["Lungo", "Kieni", 20, 60],
  ]);
  await like("lungo");
  expect(inList()).toEqual([["Flat White", "Kieni", 20, 40]]);
});

test("one that was removed in another app doesn't come back, until it's a favorite again", async () => {
  await like("flatWhite");
  list = [];
  await act(() => shelf.choose(KIENI.id));
  expect(list).toEqual([]);
  await like("flatWhite");
  await like("flatWhite");
  expect(inList()).toEqual([["Flat White", "Kieni", 20, 40]]);
});

test("without a connection nothing is taken out of the list", async () => {
  await like("flatWhite");
  await act(() => station.change({ store: { all: undefined } }));
  await act(() => station.change({ store: { all: {} } }));
  expect(station.commands.removeRecipe).not.toHaveBeenCalled();
});

test("what another app changed is asked about, and never overwritten before that", async () => {
  await like("flatWhite");
  await act(() => drink.become("flatWhite"));
  expect(sharing.changed).toBeUndefined();
  changeThere({ grind: "2.2", steam: { ...list[0]!.values.steam!, seconds: 40 } });
  await lookAgain();
  expect(sharing.changed).toMatchObject({
    kind: "flatWhite",
    coffee: { name: "Huila" },
    changes: [
      { field: "grind", ritual: "2.4", other: "2.2" },
      { field: "steamTime", other: 40 },
    ],
  });
  // It's about the coffee that was in it.
  await act(() => shelf.choose(KIENI.id));
  expect(sharing.changed?.coffee.name).toBe("Huila");
  expect(list[0]?.values.grind).toBe("2.2");

  await act(() => sharing.use(sharing.changed!, "other"));
  expect(sharing.changed).toBeUndefined();
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.2");
  expect(shelf.recipeOf(KIENI.id)?.grind).toBe("2.4");
  expect(drink.milk.time).toBe(40);
  expect(settingsOf(kitchen.drinks.now, "latte").ownTimes).toEqual({});
  expect(inList()).toEqual([["Flat White", "Kieni", 20, 40]]);
});

test("Ritual's values can take the place of the other app's", async () => {
  await like("espresso");
  changeThere({ dose: 19 });
  await lookAgain();
  await act(() => sharing.use(sharing.changed!, "ritual"));
  expect(sharing.changed).toBeUndefined();
  expect(shelf.recipeOf(HUILA.id)?.dose).toBe(18);
  expect(inList()).toEqual([["Espresso", "Huila", 18, 36]]);
});

test("a change that Ritual has too isn't asked about", async () => {
  await like("espresso");
  changeThere({ dose: 18.001 });
  await lookAgain();
  expect(sharing.changed).toBeUndefined();
  expect(list[0]?.isChangedElsewhere).toBe(false);
});

/** As another app has one of its own. */
const theirs = (name: string, savedAt: number, values: Partial<RecipeValues> = {}): SharedRecipe => ({
  id: name as SharedRecipeId,
  name,
  savedAt,
  values: {
    coffee: { name: "Huila", roaster: "Northside", bagId: undefined },
    grinder: undefined,
    profile: undefined,
    dose: 19,
    targetYield: 44,
    grind: "2.1",
    steam: { temperature: 150, flow: 1, seconds: 50 },
    water: undefined,
    ...values,
  },
  ritual: undefined,
  isChangedElsewhere: false,
});
const names = () => sharing.importing.recipes.map(({ name, drink: kind }) => [name, kind]);

test("other apps' recipes are found, with their drink if the name says it, and asked about once", async () => {
  list = [
    theirs("Black Apple", 1),
    theirs("Iced long black", 2),
    theirs("Without a coffee", 3, { coffee: undefined }),
    theirs("My Hot Chocolate", 4),
  ];
  await lookAgain();
  expect(names()).toEqual([
    ["My Hot Chocolate", undefined],
    ["Iced long black", "longBlack"],
    ["Black Apple", undefined],
  ]);
  expect(sharing.importing.isNew).toBe(true);
  await act(() => sharing.importing.notNow());
  expect(sharing.importing.isNew).toBe(false);
  expect(names()).toHaveLength(3);
  list = [...list, theirs("Morning Flat White", 5)];
  await lookAgain();
  expect(sharing.importing.isNew).toBe(true);
  // Ritual's own aren't theirs.
  await like("flatWhite");
  expect(names()).toHaveLength(4);
});

test("a recipe becomes how its coffee is made in that drink, and the other app keeps it", async () => {
  station.commands.addCoffee.mockResolvedValue({ type: "added", id: "New" as CoffeeId });
  list = [
    theirs("Morning Flat White", 2),
    theirs("Lungo", 1, { coffee: { name: "New", roaster: "Else", bagId: undefined }, targetYield: 60 }),
  ];
  const before = structuredClone(list);
  await lookAgain();
  const [flatWhite, lungo] = sharing.importing.recipes;
  const picked = [
    { from: flatWhite!, drink: "flatWhite" },
    { from: lungo!, drink: "lungo" },
  ] as const;
  expect(sharing.importing.before(picked[0])).toMatchObject({ dose: 18 });
  const milk = settingsOf(kitchen.drinks.now, "flatWhite");
  let result: unknown;
  await act(async () => (result = await sharing.importing.add(picked)));
  expect(result).toEqual({ type: "done" });
  expect(shelf.recipeFor(HUILA.id, "flatWhite", undefined)).toEqual({
    ...RECIPE,
    dose: 19,
    targetYield: 44,
    grind: "2.1",
  });
  expect(station.commands.addCoffee).toHaveBeenCalledExactlyOnceWith({ name: "New", roaster: "Else" });
  const recipeOf = (kind: DrinkKind) => shelf.recipeFor("New" as CoffeeId, kind, undefined);
  expect(recipeOf("lungo")).toMatchObject({ dose: 19, targetYield: 60 });
  expect(recipeOf("espresso")).toMatchObject({ dose: 19, targetYield: 38 });
  // The steam is for every coffee, so one recipe doesn't change it.
  expect(settingsOf(kitchen.drinks.now, "flatWhite")).toEqual(milk);
  expect(list).toEqual(before);
  expect(sharing.importing.isNew).toBe(false);
});

test("two that go to the same place are known, and so is a grind for another grinder", async () => {
  const mine = aGrinder("mine", "Zero");
  await act(() => station.change({ grinder: { records: [mine] } }));
  await act(() => shelf.useGrinder(mine.id, mine.burrsIn!));
  list = [theirs("A", 1, { grinder: { id: "other", name: "Else" } }), theirs("B", 2)];
  await lookAgain();
  const [b, a] = sharing.importing.recipes;
  const placeOf = (from: typeof a, kind: DrinkKind) => sharing.importing.placeOf({ from: from!, drink: kind });
  expect(placeOf(a, "espresso")).toBe(placeOf(b, "flatWhite"));
  expect(placeOf(a, "espresso")).not.toBe(placeOf(b, "lungo"));
  expect([a?.recipe.grind, b?.recipe.grind]).toEqual([undefined, "2.1"]);
});
