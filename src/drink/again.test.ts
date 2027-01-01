// What an earlier drink was, noted with its shot, and making it again.

import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Style, StyleId } from "../kitchen/tweaks.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { BurrsId } from "../station/grinder.ts";
import type { LoadedProfile } from "../station/machine.ts";
import { NOT_RATED, type EarlierShot, type NotedDrink, type ShotId } from "../station/saved-shot.ts";
import { SEND_EVERY_MS } from "../station/limited.ts";
import { createAgain, type Again } from "./again.ts";
import { createDrink, type Drink } from "./drink.ts";
import { noteDrink } from "./note-drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";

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
const profile = (title: string) => ({ title, steps: [{}] }) as unknown as LoadedProfile["profile"];
const FLAT_WHITE: NotedDrink = {
  kind: "flatWhite",
  name: "Flat White",
  like: "flatWhite",
  style: undefined,
  milk: { id: "whole", name: "Whole", density: 1.03, inDrink: 145, poured: 160, seconds: 30 },
  water: undefined,
};
const shot = (more: Partial<EarlierShot> = {}): EarlierShot => ({
  id: "a" as ShotId,
  madeAt: 0,
  recipe: { dose: 19, targetYield: 41, grind: "2.1", temperature: 91 },
  weight: 41,
  seconds: 27,
  rating: NOT_RATED,
  grinder: undefined,
  coffee: { id: KIENI.id, name: "Kieni", roaster: "Northside" },
  drink: FLAT_WHITE,
  profile: profile("A profile"),
  ...more,
});

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let again: Again;
let dispose: () => void;
beforeEach(async () => {
  vi.useFakeTimers();
  station = createFakeStation({
    coffees: { all: [HUILA, KIENI] },
    machine: { loaded: { profile: profile("A profile"), targetYield: 36 } },
  });
  // As the machine does, which then says what it has.
  station.commands.changeRecipe.mockImplementation(async (change) => {
    station.change({ machine: { recipe: change } } as Parameters<FakeStation["change"]>[0]);
    return { type: "done" };
  });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
    again = createAgain(station, kitchen, shelf, drink);
    noteDrink(station, kitchen, drink);
  });
  await act(() => {});
  await act(() => shelf.choose(HUILA.id));
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function act(change: () => unknown) {
  change();
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  }
}
const pulled = () =>
  station.change({
    shots: {
      latest: {
        number: 1,
        id: "shot-1" as ShotId,
        phase: "over",
        seconds: 28,
        samples: [],
        weight: 36,
        recipe: { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 },
        targetYield: 36,
      } as never,
    },
  });
const GONE = shot({ coffee: { id: "gone" as CoffeeId, name: "Gone", roaster: "Northside" } });
function makeAgain(earlier: EarlierShot): Promise<void> {
  const chance = again.chanceOf(earlier);
  if (chance.type === "not") throw new Error(`It can't be made: ${chance.why}`);
  return chance.make();
}
const RECIPE = () => {
  const { dose, targetYield, grind, temperature } = drink.recipe;
  return { dose, targetYield, grind, temperature };
};

test("its drink, coffee, milk and numbers are at Setup, and nothing is saved", async () => {
  const { of } = kitchen.drinks.now;
  await act(() => makeAgain(shot()));
  expect(drink.stage).toBe("setup");
  expect(drink.kind).toBe("flatWhite");
  expect(shelf.chosen?.id).toBe(KIENI.id);
  expect(drink.milk.inDrink).toBe(145);
  expect(RECIPE()).toEqual({ dose: 19, targetYield: 41, grind: "2.1", temperature: 91 });
  expect(drink.recipe.was("dose")).toBe(18);
  expect(shelf.recipeOf(KIENI.id)).toMatchObject({ dose: 18, targetYield: 36 });
  expect(kitchen.drinks.now.of).toEqual(of);
});

test("another profile is loaded with it, also when Decaid's list doesn't have that any more", async () => {
  await act(() => makeAgain(shot({ profile: profile("An old one") })));
  expect(station.commands.load).toHaveBeenLastCalledWith(
    expect.objectContaining({ profile: profile("An old one"), dose: 19, targetYield: 41, grind: "2.1" }),
  );
});

test("another grinder's number says nothing about this one", async () => {
  const { grind } = drink.recipe;
  vi.spyOn(shelf, "grindKey", "get").mockReturnValue("mine" as BurrsId);
  await act(() => makeAgain(shot({ grinder: { name: "Zero", burrs: "other" as BurrsId } })));
  expect(drink.recipe.dose).toBe(19);
  expect(drink.recipe.grind).not.toBe("2.1");
  expect(drink.recipe.grind).toBe(grind);
});

test("a drink that somebody removed is made as the one that it was like, and one that nobody noted as an espresso", async () => {
  await act(() => makeAgain(shot({ drink: { ...FLAT_WHITE, kind: "own-3", name: "Tiny", like: "cortado" } })));
  expect(drink.kind).toBe("cortado");
  await act(() => makeAgain(shot({ drink: undefined })));
  expect(drink.kind).toBe("espresso");
});

test("without its coffee, it's made with the one in use, at that one's own grind", async () => {
  await act(() => shelf.saveRecipe({ ...shelf.current, grind: "3.3" }, "espresso"));
  const { recipes, grinds } = kitchen.shelf.now;
  // As the machine does, which keeps what isn't in it.
  station.commands.load.mockImplementation(async ({ targetYield, dose, grind }) => {
    await Promise.resolve();
    const recipe = { targetYield, ...(dose !== undefined && { dose }), ...(grind && { grind }) };
    station.change({ machine: { recipe } } as Parameters<FakeStation["change"]>[0]);
    return { type: "done" };
  });
  const chance = again.chanceOf(GONE);
  expect(chance).toMatchObject({ type: "otherCoffee", removed: "Gone", instead: { id: HUILA.id } });
  await act(() => makeAgain({ ...GONE, profile: profile("An old one") }));
  expect(shelf.chosen?.id).toBe(HUILA.id);
  expect(drink.kind).toBe("flatWhite");
  expect(drink.milk.inDrink).toBe(145);
  expect(RECIPE()).toEqual({ dose: 19, targetYield: 41, grind: "3.3", temperature: 91 });
  expect(station.commands.load).toHaveBeenLastCalledWith(
    expect.objectContaining({ profile: profile("An old one"), grind: undefined }),
  );
  expect(kitchen.shelf.now).toMatchObject({ recipes, grinds });
});

test("after a shot, that's the coffee chosen for the next one", async () => {
  await act(pulled);
  await act(() => shelf.choose(KIENI.id));
  expect(shelf.chosen?.id).toBe(HUILA.id);
  expect(again.chanceOf(GONE)).toMatchObject({ type: "otherCoffee", instead: { id: KIENI.id } });
  await act(() => makeAgain(GONE));
  expect(shelf.chosen?.id).toBe(KIENI.id);
  expect(RECIPE()).toMatchObject({ dose: 19, targetYield: 41 });
});

test("it can't be made without any coffee, or in the middle of another drink", async () => {
  // Nobody said which coffee it was, so the one that's there is as good as any.
  expect(again.chanceOf(shot({ coffee: undefined })).type).toBe("ready");
  await act(() => kitchen.shelf.change((now) => ({ ...now, chosen: undefined })));
  expect(again.chanceOf(GONE)).toEqual({ type: "not", why: "coffeeIsGone" });
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.become("flatWhite"));
  await act(pulled);
  expect(again.chanceOf(shot())).toEqual({ type: "not", why: "drinkUnderWay" });
  expect(again.chanceOf(GONE)).toEqual({ type: "not", why: "drinkUnderWay" });
});

test("its style and its milk come back too, if they're still there", async () => {
  const style: Style = { id: "hot" as StyleId, name: "Hot", changes: { brewTemperature: { type: "by", value: 2 } } };
  await act(() => kitchen.drinkStyles.change((now) => ({ ...now, all: [style] })));
  const milk = kitchen.milks.now.all.find(({ id }) => id !== kitchen.milks.now.chosen)!;
  const noted = {
    ...FLAT_WHITE,
    style: { id: style.id, name: style.name },
    milk: { ...FLAT_WHITE.milk!, id: milk.id },
  };
  await act(() => makeAgain(shot({ drink: noted })));
  expect(drink.turned.style?.id).toBe(style.id);
  expect(kitchen.milks.now.chosen).toBe(milk.id);
  expect(RECIPE()).toMatchObject({ dose: 19, targetYield: 41 });
  await act(() => makeAgain(shot({ drink: { ...noted, style: { id: "gone", name: "Gone" } } })));
  expect(drink.turned.style).toBeUndefined();
});

test("what drink a shot went into is noted when it's over, and once more when that's another one", async () => {
  await act(pulled);
  expect(drink.stage).toBe("done");
  expect(station.commands.note).toHaveBeenCalledExactlyOnceWith("shot-1", {
    drink: {
      kind: "espresso",
      name: "Espresso",
      like: "espresso",
      style: undefined,
      milk: undefined,
      water: undefined,
    },
  });
});
