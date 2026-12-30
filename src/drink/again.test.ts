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
const RECIPE = () => {
  const { dose, targetYield, grind, temperature } = drink.recipe;
  return { dose, targetYield, grind, temperature };
};

test("its drink, coffee, milk and numbers are at Setup, and nothing is saved", async () => {
  const { of } = kitchen.drinks.now;
  await act(() => again.make(shot()));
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
  await act(() => again.make(shot({ profile: profile("An old one") })));
  expect(station.commands.load).toHaveBeenLastCalledWith(
    expect.objectContaining({ profile: profile("An old one"), dose: 19, targetYield: 41, grind: "2.1" }),
  );
});

test("another grinder's number says nothing about this one", async () => {
  const { grind } = drink.recipe;
  vi.spyOn(shelf, "grindKey", "get").mockReturnValue("mine" as BurrsId);
  await act(() => again.make(shot({ grinder: { name: "Zero", burrs: "other" as BurrsId } })));
  expect(drink.recipe.dose).toBe(19);
  expect(drink.recipe.grind).not.toBe("2.1");
  expect(drink.recipe.grind).toBe(grind);
});

test("a drink that somebody removed is made as the one that it was like, and one that nobody noted as an espresso", async () => {
  await act(() => again.make(shot({ drink: { ...FLAT_WHITE, kind: "own-3", name: "Tiny", like: "cortado" } })));
  expect(drink.kind).toBe("cortado");
  await act(() => again.make(shot({ drink: undefined })));
  expect(drink.kind).toBe("espresso");
});

test("it can't be made without its coffee, or in the middle of another drink", async () => {
  const gone = shot({ coffee: { id: "gone" as CoffeeId, name: "Gone", roaster: "Northside" } });
  expect(again.whyNot(gone)).toBe("coffeeIsGone");
  // Nobody said which coffee it was, so the one that's there is as good as any.
  expect(again.whyNot(shot({ coffee: undefined }))).toBeUndefined();
  await act(() => drink.become("flatWhite"));
  await act(pulled);
  expect(again.whyNot(shot())).toBe("drinkUnderWay");
  await act(() => again.make(shot()));
  expect(shelf.chosen?.id).toBe(HUILA.id);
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
  await act(() => again.make(shot({ drink: noted })));
  expect(drink.turned.style?.id).toBe(style.id);
  expect(kitchen.milks.now.chosen).toBe(milk.id);
  expect(RECIPE()).toMatchObject({ dose: 19, targetYield: 41 });
  await act(() => again.make(shot({ drink: { ...noted, style: { id: "gone", name: "Gone" } } })));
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
