import { SEND_EVERY_MS } from "../station/limited.ts";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { settingsOf } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk } from "../kitchen/milks.ts";
import {
  chosenStyle,
  readStyles,
  withoutStyle,
  withStyle,
  type StyleChanges,
  type StyleId,
} from "../kitchen/tweaks.ts";
import { grams } from "../kitchen/units.ts";
import type { Percent } from "../kitchen/tweaks.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { ShotId } from "../station/history.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";
import { styledShot, tweaked, tweakFor } from "./styled.ts";
import { createTasting } from "./tasting.ts";
import { createUnsaved, type ChangeKey, type Unsaved } from "./unsaved.ts";

const HUILA: Coffee = {
  id: "huila" as CoffeeId,
  name: "Huila",
  roaster: "Northside",
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags: [],
  finished: undefined,
  look: undefined,
};
const style = (changes: StyleChanges, id = "a") => ({ id: id as StyleId, name: id, changes });
const percent = (value: number) => value as Percent;
const EXTRA_HOT: StyleChanges = { milkTemperature: { type: "by", value: 5 } };
const LIGHT: StyleChanges = { milk: { type: "by", value: percent(-25) } };
const LONGER: StyleChanges = { ratio: { type: "to", value: 2.5 } };

describe("a tweak", () => {
  test("is a value or an amount, and never goes past what Ritual allows", () => {
    expect(tweaked("milkTemperature", 60, { type: "by", value: 5 })).toBe(65);
    expect(tweaked("milkTemperature", 68, { type: "by", value: 5 })).toBe(70);
    expect(tweaked("waterTemperature", 80, { type: "to", value: 85 })).toBe(85);
    expect(tweaked("milk", 130, { type: "by", value: -25 })).toBe(98);
    expect(tweaked("milk", 10, { type: "by", value: -25 })).toBe(10);
    expect(tweaked("dose", 18, undefined)).toBe(18);
  });

  test("that's worked out from a value gives that value again", () => {
    for (const usual of [40, 130, 180, 300]) {
      for (const value of [35, 105, 199, 300]) {
        expect(tweaked("milk", usual, tweakFor("milk", "by", usual, value))).toBe(value);
      }
    }
    expect(tweakFor("milkTemperature", "by", 60, 68)).toEqual({ type: "by", value: 8 });
  });

  test("leaves the yield to the dose, unless there's a ratio", () => {
    const recipe = { dose: 18, targetYield: 36, temperature: undefined };
    expect(styledShot(recipe, style({ dose: { type: "to", value: 20 } }))).toMatchObject({ dose: 20, targetYield: 40 });
    expect(styledShot(recipe, style({ ...LONGER, dose: { type: "by", value: 2 } }))).toMatchObject({
      dose: 20,
      targetYield: 50,
    });
    // Nobody knows 1° more than what.
    expect(styledShot(recipe, style({ brewTemperature: { type: "by", value: 1 } })).temperature).toBeUndefined();
    expect(styledShot(recipe, style({ brewTemperature: { type: "to", value: 94 } })).temperature).toBe(94);
  });
});

test("what's kept of a style is read with care", () => {
  const { all, chosen } = readStyles({
    chosen: "gone",
    all: [
      { id: "a", name: "A", changes: { ratio: { type: "by", value: 1 }, dose: { type: "to", value: "20" }, milk: 3 } },
      { id: "b", name: "B", changes: { milk: { type: "by", value: -25 }, water: { type: "to", value: 0 } } },
      { id: "c" },
    ],
  });
  expect(chosen).toBeUndefined();
  expect(all.map(({ changes }) => changes)).toEqual([{}, { milk: { type: "by", value: -25 } }]);
});

describe("a style in a drink", () => {
  let station: FakeStation;
  let kitchen: Kitchen;
  let drink: Drink;
  let shelf: Shelf;
  let unsaved: Unsaved;
  let recipe: { dose: number; targetYield: number; grind: string; temperature: number };
  let dispose: () => void;
  beforeEach(async () => {
    localStorage.clear();
    recipe = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 };
    vi.useFakeTimers();
    station = createFakeStation({ coffees: { all: [HUILA] }, machine: { recipe } });
    createRoot((end) => {
      dispose = end;
      kitchen = createKitchen(station);
      drink = createDrink(station, kitchen);
      shelf = createShelf(station, kitchen, drink);
      unsaved = createUnsaved(kitchen, drink, createTasting(station, kitchen, shelf, drink));
    });
    // As Decaid does it: what it's told is what it says from then on.
    station.commands.changeRecipe.mockImplementation(async (change) => {
      await Promise.resolve();
      recipe = { ...recipe, ...change, grind: change.grind ?? recipe.grind };
      station.change({ machine: { recipe } });
      return { type: "done" };
    });
    await act(() => shelf.choose(HUILA.id));
  });
  afterEach(() => {
    dispose();
    vi.useRealTimers();
  });
  async function act(what: () => unknown) {
    what();
    for (let time = 0; time < 5; time++) {
      flush();
      await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
    }
  }
  const put = (changes: StyleChanges, id = "a") =>
    act(() => kitchen.drinkStyles.change((now) => ({ ...withStyle(now, style(changes, id)), chosen: id as StyleId })));
  const takeOff = () => act(() => kitchen.drinkStyles.change((now) => ({ ...now, chosen: undefined })));
  const making = () => {
    const { dose, targetYield, grind, temperature } = drink.recipe;
    return { dose, targetYield, grind, temperature };
  };
  const rows = () => unsaved.rows.map(({ key, from, to, source, isSaved }) => [key, from, to, source.type, isSaved]);
  const save = (...keys: ChangeKey[]) => act(() => unsaved.save(keys));
  const changes = () => chosenStyle(kitchen.drinkStyles.now)?.changes;
  async function pull(number = 1) {
    const latest = {
      number,
      id: `shot-${number}` as ShotId,
      seconds: 28,
      weight: recipe.targetYield,
      targetYield: recipe.targetYield,
      recipe,
      samples: [],
    };
    await act(() => station.change({ shots: { latest: { ...latest, phase: "pouring" } } }));
    await act(() => station.change({ shots: { latest: { ...latest, phase: "over" } } }));
  }

  test("hotter milk takes longer, whatever the milk, and nothing is saved for it", async () => {
    await act(() => drink.become("flatWhite"));
    const usual = drink.milk.time;
    const before = JSON.stringify([kitchen.milks.now, kitchen.drinks.now]);
    await put(EXTRA_HOT);
    expect(drink.milk.milk.target).toBe(65);
    expect(drink.milk.time).toBe(Math.round((usual * 61) / 56));
    expect(rows()).toEqual([]);
    expect(JSON.stringify([kitchen.milks.now, kitchen.drinks.now])).toBe(before);
    await takeOff();
    expect(drink.milk.time).toBe(usual);
  });

  test("a drink's own time follows a style too", async () => {
    await act(() => drink.become("flatWhite"));
    const { id } = chosenMilk(kitchen.milks.now);
    await act(() => drink.milk.setOwnTime(true));
    await act(() => drink.milk.changeTime(26));
    await save("steamTime");
    expect(settingsOf(kitchen.drinks.now, "flatWhite").ownTimes[id]).toBeCloseTo(26 / drink.milk.target);
    await act(() => drink.startNew());
    await put(EXTRA_HOT);
    expect(drink.milk.time).toBe(Math.round((26 * 61) / 56));
  });

  test("the shot is made as it says, in every drink, and as before once it's off", async () => {
    await put(LONGER);
    expect(making()).toMatchObject({ dose: 18, targetYield: 45, grind: "2.4" });
    expect(drink.recipe.was("targetYield")).toBeUndefined();
    await act(() => drink.become("lungo"));
    expect(making().targetYield).toBe(45);
    await takeOff();
    expect(making().targetYield).toBe(54);
    await act(() => drink.become("espresso"));
    expect(making().targetYield).toBe(36);
    expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 36 });
  });

  test("only what it changes is made anew, so what somebody dialed in stays", async () => {
    await act(() => drink.recipe.change({ grind: "2.3", targetYield: 40 }));
    await put(LONGER);
    expect(making()).toMatchObject({ targetYield: 45, grind: "2.3" });
    expect(drink.recipe.was("grind")).toBe("2.4");
  });

  test("one that's removed takes its values along, and leaves what somebody dialed in", async () => {
    await put(LONGER);
    await act(() => drink.recipe.change({ grind: "2.3" }));
    await act(() => kitchen.drinkStyles.change((now) => withoutStyle(now, "a" as StyleId)));
    expect(making()).toMatchObject({ targetYield: 36, grind: "2.3" });
  });

  test("one that has nothing to do with the shot tells the machine nothing", async () => {
    station.commands.changeRecipe.mockClear();
    await put(LIGHT);
    await takeOff();
    expect(station.commands.changeRecipe).not.toHaveBeenCalled();
  });

  test("a machine that doesn't take it isn't asked over and over", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    station.commands.changeRecipe.mockClear();
    station.commands.changeRecipe.mockImplementation(() => Promise.resolve({ type: "unreachable" }));
    await put(LONGER);
    expect(station.commands.changeRecipe).toHaveBeenCalledTimes(1);
  });

  test("a break takes it off", async () => {
    await put(LONGER);
    await act(() => shelf.backToUsual());
    expect(kitchen.drinkStyles.now.chosen).toBeUndefined();
    expect(making().targetYield).toBe(36);
    expect(shelf.recipeOf(HUILA.id)).toMatchObject({ targetYield: 36 });
  });

  test("what it changes goes back to it as an amount, and undo takes that back", async () => {
    await act(() => drink.become("flatWhite"));
    await put({ ...LIGHT, ...EXTRA_HOT });
    expect(drink.milk.inDrink).toBe(98);
    await pull();
    await act(() => drink.milk.changeInDrink(grams(105)));
    await act(() => drink.milk.changeTime(Math.round((drink.milk.time * 64) / 61)));
    expect(rows().map(([key, from, , source]) => [key, from, source])).toEqual([
      ["milk", 98, "style"],
      ["milkTemperature", 65, "style"],
    ]);
    expect(unsaved.about("steamTime").isUnsaved).toBe(true);
    await save("milk");
    expect(changes()?.milk).toEqual({ type: "by", value: -19.2 });
    expect(settingsOf(kitchen.drinks.now, "flatWhite").milk).toBe(130);
    await save("milkTemperature");
    expect(changes()?.milkTemperature?.type).toBe("by");
    expect(changes()?.milkTemperature?.value).toBeGreaterThan(5);
    expect(unsaved.count).toBe(0);
    await act(() => unsaved.undo?.());
    expect(changes()?.milkTemperature).toEqual({ type: "by", value: 5 });
  });

  test("the coffee never gets what the style changed", async () => {
    await put({ ...LONGER, dose: { type: "to", value: 20 } });
    expect(making()).toMatchObject({ dose: 20, targetYield: 50 });
    await act(() => drink.recipe.change({ grind: "2.3", targetYield: 52 }));
    await pull();
    expect(rows()).toEqual([
      ["grind", "2.4", "2.3", "coffee", false],
      ["targetYield", 50, 52, "style", false],
    ]);
    await save("grind", "targetYield");
    expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 36, grind: "2.3" });
    expect(changes()?.ratio).toEqual({ type: "to", value: 2.6 });
    expect(unsaved.count).toBe(0);
  });

  test("a yield that's saved under a style's dose is that ratio for the coffee's own", async () => {
    await put({ dose: { type: "to", value: 20 } });
    await act(() => drink.recipe.change({ targetYield: 50 }));
    await pull();
    await save("targetYield");
    expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 45 });
    expect(unsaved.count).toBe(0);
  });

  test("changes become a new style, which is on from then on, and undo takes it back", async () => {
    await act(() => drink.become("flatWhite"));
    await act(() => drink.recipe.change({ targetYield: 45, grind: "2.3" }));
    await pull();
    await act(() => drink.milk.changeInDrink(grams(105)));
    const keys: ChangeKey[] = ["grind", "targetYield", "milk"];
    expect(unsaved.asStyle(["grind"])).toBeUndefined();
    const found = unsaved.asStyle(keys);
    expect(found).toEqual({ ratio: { type: "to", value: 2.5 }, milk: { type: "by", value: -19.2 } });
    await act(() => unsaved.saveAsStyle(keys, style(found ?? {}, "new")));
    // The grind isn't in it, because every coffee needs its own.
    expect(rows().map(([key, , , source, isSaved]) => [key, source, isSaved])).toEqual([
      ["grind", "coffee", false],
      ["targetYield", "style", true],
      ["milk", "style", true],
    ]);
    expect(unsaved.asStyle(["grind"])).toBeUndefined();
    await act(() => unsaved.undo?.());
    expect(kitchen.drinkStyles.now).toEqual({ chosen: undefined, all: [] });
    expect(unsaved.count).toBe(3);
    await act(() => unsaved.saveAsStyle(keys, style(found ?? {}, "new")));
    await act(() => drink.startNew());
    expect(making()).toMatchObject({ targetYield: 45, grind: "2.3" });
    expect(drink.milk.inDrink).toBe(105);
    expect(shelf.recipeOf(HUILA.id)).toMatchObject({ targetYield: 36, grind: "2.4" });
  });
});
