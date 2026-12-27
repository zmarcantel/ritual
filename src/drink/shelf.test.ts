import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Bag, BagId, Coffee, CoffeeId } from "../station/coffees.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { ShotId } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import { SEND_AFTER_MS } from "./draft.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";

const bag = (id: string, left: number): Bag => ({ id: id as BagId, size: 250, left, roastedAt: undefined });
const coffee = (id: string, name: string, roaster: string, ...bags: Bag[]): Coffee => ({
  id: id as CoffeeId,
  name,
  roaster,
  country: undefined,
  processing: undefined,
  notes: undefined,
  bags,
});
const HUILA = coffee("huila", "Huila", "Northside", bag("old", 12), bag("new", 162));
const KIENI = coffee("kieni", "Kieni", "Harbor");
const LOADED = { profile: { title: "A profile", steps: [{}] }, targetYield: 36 } as unknown as LoadedProfile;

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let dispose: () => void;
beforeEach(async () => {
  vi.useFakeTimers();
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] }, machine: { loaded: LOADED } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
  });
  await settle();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function settle() {
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(SEND_AFTER_MS);
  }
}
async function act(what: () => unknown) {
  const result = what();
  await settle();
  return result;
}
const shot = (phase: Shot["phase"], number = 1): Shot => ({
  number,
  id: `shot-${number}` as ShotId,
  phase,
  seconds: 28,
  weight: 36,
  targetYield: 36,
  recipe: { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 },
  samples: [],
});
const pull = async (number = 1) => {
  await act(() => station.change({ shots: { latest: shot("pouring", number) } }));
  await act(() => station.change({ shots: { latest: shot("over", number) } }));
};

test("a coffee brings its recipe, and says so to Decaid", async () => {
  expect(shelf.chosen).toBeUndefined();
  expect(station.commands.useCoffee).not.toHaveBeenCalled();
  await act(() => shelf.choose(HUILA.id));
  // It had none, so it's made as what's set now.
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 36, grind: "2.4", profile: LOADED.profile });
  expect(station.commands.load).not.toHaveBeenCalled();
  expect(station.commands.useCoffee).toHaveBeenLastCalledWith({
    id: "huila",
    name: "Huila",
    roaster: "Northside",
    bagId: "old",
  });
  const recipe = { dose: 17, targetYield: 43, grind: "2.2", temperature: 94, profile: LOADED.profile };
  await act(() => kitchen.shelf.change((now) => ({ ...now, recipes: { ...now.recipes, [KIENI.id]: recipe } })));
  await act(() => shelf.choose(KIENI.id));
  expect(station.commands.load).toHaveBeenCalledExactlyOnceWith({
    profile: LOADED.profile,
    targetYield: 43,
    dose: 17,
    grind: "2.2",
  });
});

test("once the shot is pulled, another coffee is for the next drink", async () => {
  await act(() => shelf.choose(HUILA.id));
  await pull();
  await act(() => shelf.choose(KIENI.id));
  expect([shelf.chosen?.name, shelf.next?.name]).toEqual(["Huila", "Kieni"]);
  await act(() => drink.startNew());
  expect([shelf.chosen?.name, shelf.next?.name]).toEqual(["Kieni", undefined]);
});

test("each shot takes its dose from the bag in use, unless nobody counts", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.useBag(HUILA.id, "new" as BagId));
  expect(shelf.bagsOf(HUILA).map(({ id }) => id)).toEqual(["new", "old"]);
  await pull();
  expect(station.commands.takeFrom).toHaveBeenCalledExactlyOnceWith("new", 18, "shot-1");
  await act(() => shelf.countBags(false));
  await pull(2);
  expect(station.commands.takeFrom).toHaveBeenCalledOnce();
});

test("a new bag is in use at once, and is fresh until its first shot", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.addBag(HUILA, { size: 250 }, HUILA.bags[0]));
  expect(station.commands.changeBag).toHaveBeenCalledWith("old", { isFinished: true });
  const more = { ...HUILA, bags: [...HUILA.bags, bag("new bag", 250)] };
  await act(() => station.change({ coffees: { all: [more, KIENI] } }));
  expect(shelf.bagsOf(more)[0]?.id).toBe("new bag");
  expect(shelf.isBagFresh).toBe(true);
  await pull();
  expect(shelf.isBagFresh).toBe(false);
});

test("undo puts back that bag or coffee, and nothing else", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.makeUsual(HUILA.id));
  await act(() => shelf.finishBag(HUILA, HUILA.bags[1]!));
  expect(shelf.undo?.text).toBe("Finished a bag of Huila, 162g left.");
  await act(() => shelf.undo!.run());
  expect(station.commands.changeBag).toHaveBeenLastCalledWith("new", { isFinished: false });
  expect(shelf.undo).toBeUndefined();

  await act(() => shelf.remove(HUILA));
  expect(shelf.chosen).toBeUndefined();
  await act(() => shelf.makeUsual(KIENI.id));
  await act(() => shelf.undo!.run());
  expect(station.commands.restoreCoffee).toHaveBeenCalledWith("huila");
  expect([shelf.chosen?.name, shelf.usual?.name]).toEqual(["Huila", "Kieni"]);
  // The next shot is the end of it.
  await act(() => shelf.remove(HUILA));
  await pull();
  expect(shelf.undo).toBeUndefined();
});

test("two with the same name say whose they are, and the same roaster can't have both", async () => {
  const other = coffee("other", "huila", "Harbor");
  await act(() => station.change({ coffees: { all: [HUILA, KIENI, other] } }));
  expect([HUILA, KIENI, other].map((each) => shelf.nameOf(each))).toEqual([
    "Huila, Northside",
    "Kieni",
    "huila, Harbor",
  ]);
  expect(shelf.isTaken({ name: " HUILA ", roaster: "northside" })).toBe(true);
  expect(shelf.isTaken({ name: "Huila", roaster: "Northside" }, HUILA.id)).toBe(false);
  expect(shelf.isTaken({ name: "Huila", roaster: "Elsewhere" })).toBe(false);
});

test("a recipe only changes when somebody says so, and a break brings back the usual", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.makeUsual(HUILA.id));
  await act(() =>
    station.change({ machine: { recipe: { dose: 18, targetYield: 40, grind: "2.3", temperature: 93 } } }),
  );
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.4");
  await act(() => shelf.saveRecipe(shelf.current));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ grind: "2.3", targetYield: 40 });
  await act(() => shelf.choose(KIENI.id));
  await act(() => shelf.backToUsual());
  expect(shelf.chosen?.name).toBe("Huila");
});

test("a coffee that's removed goes out of the next shots, and out of a cleaning's way", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.remove(HUILA));
  expect(station.commands.useCoffee).toHaveBeenLastCalledWith(undefined);
  await act(() => shelf.saveRecipe(shelf.current));

  const recipe = { dose: 17, targetYield: 43, grind: "2.2", temperature: 94, profile: LOADED.profile };
  await act(() => kitchen.shelf.change((now) => ({ ...now, recipes: { [KIENI.id]: recipe } })));
  await act(() => station.change({ machine: { profile: { isForDrinking: false } } }));
  await act(() => shelf.choose(KIENI.id));
  expect(station.commands.load).not.toHaveBeenCalled();
  expect(kitchen.cleanings.now.recipe).toMatchObject({ profile: LOADED.profile, dose: 17, grind: "2.2" });
});
