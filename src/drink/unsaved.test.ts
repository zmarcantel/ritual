import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import {
  settingsOf,
  withDrink,
  type DrinkKind,
  type NewDrink,
  type OwnDrink,
  type OwnDrinkId,
} from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, secondsPerGram } from "../kitchen/milks.ts";
import { withStyle, type Style, type StyleId } from "../kitchen/tweaks.ts";
import { grams, milliliters } from "../kitchen/units.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { ShotId } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";
import { createTasting } from "./tasting.ts";
import { createUnsaved, type ChangeKey, type Edits, type Unsaved } from "./unsaved.ts";

const coffee = (id: string): Coffee => ({
  id: id as CoffeeId,
  name: id,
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
const RECIPE = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 };

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let unsaved: Unsaved;
let dispose: () => void;
beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers();
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] } });
  // As Decaid does.
  station.commands.changeRecipe.mockImplementation(async ({ grind, ...others }) => {
    await Promise.resolve();
    station.change({ machine: { recipe: { ...others, ...(grind ? { grind } : {}) } } });
    return { type: "done" };
  });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
    unsaved = createUnsaved(kitchen, drink, createTasting(station, kitchen, shelf, drink));
  });
  await act(() => shelf.choose(HUILA.id));
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function act(what: () => unknown) {
  what();
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(0);
  }
}
const become = (kind: DrinkKind) => act(() => drink.become(kind));
const rows = () => unsaved.rows.map(({ key, from, to, source, isSaved }) => [key, from, to, source.type, isSaved]);
const save = (...keys: ChangeKey[]) => act(() => unsaved.save(keys));
const settings = (kind: DrinkKind) => settingsOf(kitchen.drinks.now, kind);
async function pull(number: number, recipe = RECIPE) {
  const shot: Shot = {
    number,
    id: `shot-${number}` as ShotId,
    phase: "pouring",
    seconds: 28,
    weight: 36,
    targetYield: 36,
    recipe,
    samples: [],
  };
  await act(() => station.change({ machine: { recipe }, shots: { latest: shot } }));
  await act(() => station.change({ shots: { latest: { ...shot, phase: "over" } } }));
}

test("nothing that's turned is saved by itself, and the next drink begins with what is", async () => {
  await become("flatWhite");
  const before = JSON.stringify([kitchen.drinks.now, kitchen.milks.now, kitchen.steamOptions.now]);
  await act(() => {
    drink.milk.changeInDrink(grams(105));
    drink.milk.changeTime(35);
    drink.milk.changeSteam({ flow: 1.2, temperature: 150 });
    drink.milk.changeLeast(grams(120));
  });
  expect(drink.milk.inDrink).toBe(105);
  expect(drink.milk.steam).toMatchObject({ flow: 1.2, temperature: 150 });
  expect(rows().map(([key]) => key)).toEqual(["milk", "steamTime", "steamFlow", "steamTemperature", "leastMilk"]);
  expect(JSON.stringify([kitchen.drinks.now, kitchen.milks.now, kitchen.steamOptions.now])).toBe(before);
  await act(() => drink.startNew());
  expect(rows()).toEqual([]);
  expect(drink.milk.inDrink).toBe(130);
});

test("each is saved to where it came from, and only that one", async () => {
  await become("flatWhite");
  await act(() => {
    drink.milk.changeInDrink(grams(105));
    drink.milk.changeSteam({ temperature: 150 });
  });
  expect(rows()).toEqual([
    ["milk", 130, 105, "drink", false],
    ["steamTemperature", 160, 150, "milk", false],
  ]);
  await save("milk");
  expect([settings("flatWhite").milk, chosenMilk(kitchen.milks.now).temperature]).toEqual([105, 160]);
  expect(rows()).toEqual([
    ["milk", 130, 105, "drink", true],
    ["steamTemperature", 160, 150, "milk", false],
  ]);
  expect(unsaved.count).toBe(1);
  await save("steamTemperature");
  expect([unsaved.count, chosenMilk(kitchen.milks.now).temperature]).toEqual([0, 150]);
});

test("undo takes back the last save, and it's unsaved again", async () => {
  await become("americano");
  await act(() => drink.turned.turnDrink({ water: { amount: milliliters(100), temperature: 85 } }));
  await save("waterAmount");
  await save("waterTemperature");
  expect(settings("americano").water).toMatchObject({ amount: 100, temperature: 85 });
  await act(() => unsaved.undo?.());
  expect(settings("americano").water.amount).toBe(100);
  expect(settings("americano").water.temperature).not.toBe(85);
  expect(rows().map(([key, , , , isSaved]) => [key, isSaved])).toEqual([
    ["waterAmount", true],
    ["waterTemperature", false],
  ]);
  expect(unsaved.undo).toBeUndefined();
});

test("a time for one drink is saved there, and a time for all of them with the milk", async () => {
  await become("flatWhite");
  await act(() => drink.milk.changeTime(35));
  const milk = kitchen.milks.now.chosen;
  await act(() => drink.milk.setOwnTime(true));
  expect(rows()).toMatchObject([["steamTime", expect.anything(), expect.anything(), "drink", false]]);
  await save("steamTime");
  expect(settings("flatWhite").ownTimes[milk]).toBeDefined();
  await act(() => drink.milk.changeTime(28));
  await act(() => drink.milk.setOwnTime(false));
  expect(rows()).toMatchObject([["steamTime", expect.anything(), expect.anything(), "milk", false]]);
  const pace = chosenMilk(kitchen.milks.now).pace;
  await save("steamTime");
  expect(settings("flatWhite").ownTimes[milk]).toBeUndefined();
  expect(chosenMilk(kitchen.milks.now).pace).not.toBe(pace);
  await act(() => unsaved.undo?.());
  expect(settings("flatWhite").ownTimes[milk]).toBeDefined();
  expect(chosenMilk(kitchen.milks.now).pace).toBe(pace);
});

test("a hot chocolate's chocolate can be saved", async () => {
  await become("hotChocolate");
  const from = drink.chocolate;
  await act(() => drink.changeChocolate(from + 5));
  expect([drink.chocolate, rows()]).toEqual([from + 5, [["chocolate", from, from + 5, "drink", false]]]);
  await act(() => drink.open("milk"));
  await act(() => drink.finish());
  await save("chocolate");
  await act(() => drink.startNew());
  expect([drink.chocolate, rows()]).toEqual([from + 5, []]);
});

test("what the shot was made with goes to the coffee, and in a lungo to that coffee's lungo", async () => {
  await pull(1, { ...RECIPE, grind: "2.3" });
  expect(rows()).toEqual([["grind", "2.4", "2.3", "coffee", false]]);
  await save("grind");
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.3");
  await act(() => drink.startNew());
  await become("lungo");
  const lungo = shelf.recipeFor(HUILA.id, "lungo", undefined)!;
  await pull(2, { ...RECIPE, targetYield: lungo.targetYield, grind: "2.8" });
  expect(rows()).toEqual([["grind", "2.3", "2.8", "coffeeInDrink", false]]);
  await save("grind");
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.3");
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)?.grind).toBe("2.8");
});

test("what's dialed in stays for more of the same drink, and goes with a break or another drink", async () => {
  const load = station.commands.changeRecipe;
  await act(() => shelf.makeUsual(HUILA.id));
  await pull(1, { ...RECIPE, grind: "2.3" });
  let times = load.mock.calls.length;
  await act(() => drink.startNew());
  expect(load).toHaveBeenCalledTimes(times);
  expect(drink.recipe.was("grind")).toBe("2.4");
  await become("flatWhite");
  expect(load).toHaveBeenCalledTimes(times + 1);
  expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ grind: "2.4" }));
  await act(() => station.change({ machine: { recipe: { ...RECIPE, grind: "2.3" } } }));
  times = load.mock.calls.length;
  await act(() => shelf.backToUsual());
  expect(load).toHaveBeenCalledTimes(times + 1);
  expect(drink.recipe.was("grind")).toBeUndefined();
  await act(() => shelf.backToUsual());
  expect(load).toHaveBeenCalledTimes(times + 1);
});

const MADE = "made" as OwnDrinkId;
const named = (its: NewDrink | undefined): OwnDrink => ({ ...its!, id: MADE, name: "Flatter White" });

test("what's the drink's own can become a new drink, and the coffee keeps the rest", async () => {
  await become("flatWhite");
  await pull(1, { ...RECIPE, grind: "2.3" });
  const before = settings("flatWhite");
  await act(() => drink.milk.changeInDrink(grams(105)));
  expect(unsaved.asDrink(["grind"])).toBeUndefined();
  const found = unsaved.asDrink(["grind", "milk"]);
  expect(found).toEqual({ ...before, like: "flatWhite", milk: 105 });

  await act(() => unsaved.saveAsDrink(["grind", "milk"], named(found)));
  expect(drink.about.name).toBe("Flatter White");
  expect(drink.stage).not.toBe("setup");
  expect(settings("flatWhite")).toEqual(before);
  expect(rows()).toEqual([
    ["grind", "2.4", "2.3", "coffee", false],
    ["milk", before.milk, 105, "drink", true],
  ]);

  await act(() => unsaved.undo?.());
  expect(drink.kind).toBe("flatWhite");
  expect(kitchen.drinks.now.own).toEqual([]);
  expect(unsaved.count).toBe(2);

  await act(() => unsaved.saveAsDrink(["milk"], named(found)));
  await act(() => drink.startNew());
  expect(drink.kind).toBe(MADE);
  expect(drink.milk.inDrink).toBe(105);
});

test("a new drink that's made of a lungo has its ratio with every coffee, and each coffee's grind for the lungo", async () => {
  await become("lungo");
  const lungo = shelf.recipeFor(HUILA.id, "lungo", undefined)!;
  await pull(1, { ...RECIPE, targetYield: lungo.targetYield, grind: "2.8", temperature: 90 });
  await save("grind", "temperature");
  await act(() => drink.startNew());
  await pull(2, { ...RECIPE, targetYield: 63, grind: "2.8", temperature: 90 });
  expect(rows()).toEqual([["targetYield", lungo.targetYield, 63, "coffeeInDrink", false]]);
  const found = unsaved.asDrink(["targetYield"]);
  expect(found?.shot.ratio).toBe(3.5);

  await act(() => unsaved.saveAsDrink(["targetYield"], named(found)));
  expect(rows().map(([key, , , , isSaved]) => [key, isSaved])).toEqual([["targetYield", true]]);
  expect(shelf.recipeFor(HUILA.id, MADE, undefined)).toMatchObject({ targetYield: 63, grind: "2.8", temperature: 90 });
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)).toMatchObject({ targetYield: lungo.targetYield });
  await act(() => unsaved.undo?.());
  expect(kitchen.shelf.now.inDrinks[HUILA.id]).not.toHaveProperty(MADE);
  expect(kitchen.shelf.now.madeFor).toBe("lungo");
});

const editable = () =>
  Object.fromEntries(unsaved.editable.map(({ key, saved, now, source }) => [key, [saved, now, source.type]]));
const edit = (edits: Edits) => act(() => unsaved.saveEdits(edits));

test("after tasting, each value is saved to where it belongs, and the next drink begins with it", async () => {
  await become("flatWhite");
  await pull(1);
  await act(() => drink.finish());
  expect(editable()).toEqual({
    dose: [18, 18, "coffee"],
    grind: ["2.4", "2.4", "coffee"],
    targetYield: [36, 36, "coffee"],
    temperature: [93, 93, "coffee"],
    milk: [130, 130, "drink"],
    milkTemperature: [60, 60, "milk"],
  });
  await edit({ dose: 18, grind: "2.6", targetYield: 36, temperature: 93, milk: 120, milkTemperature: 65 });
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, grind: "2.6", targetYield: 36 });
  expect(settings("flatWhite").milk).toBe(120);
  expect(chosenMilk(kitchen.milks.now).target).toBe(65);
  expect(rows()).toEqual([
    ["grind", "2.4", "2.6", "coffee", true],
    ["milk", 130, 120, "drink", true],
    ["milkTemperature", 60, 65, "milk", true],
  ]);
  // The shot itself was still made with the old one.
  expect(drink.shot?.recipe?.grind).toBe("2.4");
  await act(() => drink.startNew());
  expect([drink.recipe.grind, drink.recipe.was("grind"), drink.milk.inDrink]).toEqual(["2.6", undefined, 120]);
});

test("undo takes back all that was saved after tasting at once, for the machine too", async () => {
  await become("flatWhite");
  await pull(1);
  await act(() => drink.finish());
  await edit({ grind: "2.6", milk: 120, milkTemperature: 65 });
  await act(() => unsaved.undo?.());
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.4");
  expect(chosenMilk(kitchen.milks.now).target).toBe(60);
  expect(settings("flatWhite").milk).toBe(130);
  expect(drink.recipe.grind).toBe("2.4");
});

test("what's shown is what's saved: a grind that was only turned for this drink is saved too, or replaced", async () => {
  await pull(1, { ...RECIPE, grind: "2.2" });
  expect(rows()).toEqual([["grind", "2.4", "2.2", "coffee", false]]);
  expect(editable().grind).toEqual(["2.4", "2.2", "coffee"]);
  await edit({ dose: 18, grind: "2.6", targetYield: 36, temperature: 93 });
  expect(rows()).toEqual([["grind", "2.4", "2.6", "coffee", true]]);
  expect(unsaved.count).toBe(0);
});

test("another dose keeps the yield that's beside it", async () => {
  await pull(1);
  await edit({ dose: 20, targetYield: 36 });
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 20, targetYield: 36 });
  expect(drink.recipe).toMatchObject({ dose: 20, targetYield: 36 });
});

test("for a drink with its own shot, it's only this coffee in that drink", async () => {
  await become("lungo");
  const { targetYield } = shelf.recipeFor(HUILA.id, "lungo", undefined)!;
  await pull(1, { ...RECIPE, targetYield });
  expect(editable().grind).toEqual(["2.4", "2.4", "coffeeInDrink"]);
  await edit({ dose: 18, grind: "2.8", targetYield, temperature: 93 });
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.4");
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)?.grind).toBe("2.8");
});

test("a milk's temperature is the drink's where that has a time of its own, and the style's under one that changes it", async () => {
  const own = secondsPerGram({ ...chosenMilk(kitchen.milks.now), target: 55 });
  await act(() => kitchen.drinks.change((now) => withDrink(now, "flatWhite", { ownTimes: { whole: own } })));
  await become("flatWhite");
  await pull(1);
  await act(() => drink.finish());
  expect(editable().milkTemperature).toEqual([55, 55, "drink"]);
  await edit({ milkTemperature: 58 });
  expect(chosenMilk(kitchen.milks.now).target).toBe(60);
  expect(editable().milkTemperature).toEqual([58, 58, "drink"]);

  const hot: Style = {
    id: "hot" as StyleId,
    name: "Extra Hot",
    changes: { milkTemperature: { type: "by", value: 5 } },
  };
  await act(() => kitchen.drinkStyles.change((all) => ({ ...withStyle(all, hot), chosen: hot.id })));
  expect(editable().milkTemperature).toEqual([65, 65, "style"]);
  await edit({ milkTemperature: 68 });
  expect(kitchen.drinkStyles.now.all[0]?.changes.milkTemperature).toEqual({ type: "by", value: 8 });
  expect(chosenMilk(kitchen.milks.now).target).toBe(60);
});

test("an espresso without a coffee has nowhere to save anything", async () => {
  await act(() => kitchen.shelf.change((now) => ({ ...now, chosen: undefined })));
  await pull(1);
  expect(unsaved.editable).toEqual([]);
});
