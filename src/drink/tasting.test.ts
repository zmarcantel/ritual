import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { aGrinder } from "../../test/grinders.ts";
import type { BurrsId } from "../station/grinder.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { NOT_RATED, type Rating, type SavedShot, type ShotId } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";
import { createTasting, type Tasting } from "./tasting.ts";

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
const saved = (id: string, rating: Partial<Rating> = {}, weight = 36): SavedShot => ({
  id: id as ShotId,
  madeAt: 0,
  recipe: RECIPE,
  weight,
  seconds: 27,
  rating: { ...NOT_RATED, ...rating },
  grinder: undefined,
});
const idOf = (number: number) => `shot-${number}` as ShotId;

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let tasting: Tasting;
let dispose: () => void;
beforeEach(async () => {
  vi.useFakeTimers();
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
    tasting = createTasting(station, kitchen, shelf, drink);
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
async function pull(number: number, recipe = RECIPE) {
  const shot: Shot = {
    number,
    id: idOf(number),
    phase: "pouring",
    seconds: 28.04,
    weight: 36,
    targetYield: 36,
    recipe,
    samples: [],
  };
  await act(() => station.change({ shots: { latest: shot } }));
  await act(() => station.change({ shots: { latest: { ...shot, phase: "over" } } }));
}
const rated = (number: number, rating: Partial<Rating>) => ({ [idOf(number)]: { ...NOT_RATED, ...rating } });

test("each shot is kept with its time, and then the coffee's shots are asked for again", async () => {
  expect(station.commands.askHistory).toHaveBeenCalledOnce();
  await pull(1);
  expect(station.commands.note).toHaveBeenCalledExactlyOnceWith("shot-1", { seconds: 28 });
  expect(station.commands.askHistory).toHaveBeenCalledTimes(2);
  expect(station.commands.addBrewed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "Huila" }));
  expect(station.commands.askHistory).toHaveBeenLastCalledWith({
    id: "Huila",
    name: "Huila",
    roaster: "Northside",
    older: [],
  });
  expect(tasting.rating).toEqual(NOT_RATED);
  await act(() => tasting.rate({ stars: 4 }));
  expect(station.commands.note).toHaveBeenLastCalledWith("shot-1", { stars: 4 });
});

test("what dripped after Decaid saved the shot is added once the cup is lifted", async () => {
  station.change({ shots: { isCupLifted: false } });
  await pull(1);
  const { latest } = station.shots;
  await act(() => station.change({ shots: { latest: { ...latest!, weight: 36.84 } } }));
  expect(station.commands.note).toHaveBeenCalledOnce();
  await act(() => station.change({ shots: { isCupLifted: true } }));
  expect(station.commands.note).toHaveBeenCalledTimes(2);
  expect(station.commands.note).toHaveBeenLastCalledWith("shot-1", { weight: 36.8 });
  // Nothing dripped into this one.
  await pull(2);
  expect(station.commands.note).toHaveBeenCalledTimes(3);
  expect(station.commands.note).toHaveBeenLastCalledWith("shot-2", { seconds: 28 });
});

test("it's compared with the last whole shot of the same coffee", async () => {
  const shots = [saved("shot-1"), saved("early", { tastes: ["sour"] }, 12), saved("before", { tastes: ["thin"] })];
  await act(() => station.change({ history: { of: { [HUILA.id]: shots } } }));
  await pull(1);
  expect(tasting.last).toMatchObject({ id: "before" });
  expect(tasting.lastTastes).toEqual(["thin"]);
  await act(() => drink.startNew());
  expect(tasting.behind).toMatchObject({ number: 1 });
  // The list has it already.
  expect(tasting.last).toMatchObject({ id: "shot-1", madeAt: 0 });
  await act(() => station.change({ history: { of: { [HUILA.id]: shots.slice(1) } } }));
  // And here it doesn't yet, so what was said about an older one isn't about the last.
  expect(tasting.last).toMatchObject({ number: 1 });
  expect(tasting.lastTastes).toEqual([]);
  await act(() => shelf.choose(KIENI.id));
  expect(tasting.behind).toBeUndefined();
  expect(tasting.last).toBeUndefined();
});

test("what was different can be saved, whatever somebody thought of the shot", async () => {
  await pull(1, { ...RECIPE, grind: "2.3" });
  expect(tasting.changes).toEqual([{ field: "grind", from: "2.4", to: "2.3" }]);
  let putBack = () => {};
  await act(() => (putBack = tasting.saveRecipe(["grind"])));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, grind: "2.3" });
  expect(tasting.changes).toEqual([]);
  await act(() => putBack());
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ grind: "2.4" });
  expect(tasting.changes).toHaveLength(1);
});

test("a yield that follows the dose isn't a change of its own, and one that doesn't is", async () => {
  await pull(1, { ...RECIPE, dose: 20, targetYield: 40 });
  expect(tasting.changes).toEqual([{ field: "dose", from: 18, to: 20 }]);
  await act(() => void tasting.saveRecipe(["dose"]));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 20, targetYield: 40 });
  await act(() => drink.startNew());
  await pull(2, { ...RECIPE, dose: 18, targetYield: 40 });
  expect(tasting.changes.map(({ field }) => field)).toEqual(["dose", "targetYield"]);
  // Only what's saved changes.
  await act(() => void tasting.saveRecipe(["targetYield"]));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 20, targetYield: 40 });
});

test("without a change there's nothing to offer", async () => {
  await pull(1);
  await act(() => station.change({ history: { ratings: rated(1, { stars: 5 }) } }));
  expect(tasting.changes).toEqual([]);
});

test("a drink that wasn't rated is asked about once, now or later", async () => {
  await pull(1);
  expect(tasting.unrated).toBeUndefined();
  await act(() => drink.startNew());
  expect(tasting.unrated).toMatchObject({ name: "Espresso", coffee: "Huila", shot: { number: 1 } });
  expect(tasting.asksNow).toBe(true);
  await act(() => tasting.askLater());
  expect(tasting.asksNow).toBe(false);
  expect(tasting.unrated).toBeDefined();
  await act(() => tasting.rateLast({ stars: 2 }));
  expect(station.commands.note).toHaveBeenLastCalledWith("shot-1", { stars: 2 });
  await act(() => station.change({ history: { ratings: rated(1, { stars: 2 }) } }));
  expect(tasting.unrated).toBeUndefined();

  // Once the next one is done, that's the one to rate.
  await act(() => station.change({ history: { ratings: {} } }));
  await pull(2);
  expect(tasting.unrated).toBeUndefined();
  await act(() => drink.startNew());
  await act(() => tasting.dismiss());
  expect(tasting.unrated).toBeUndefined();
});

test("a shot from another grinder is nothing to compare with", async () => {
  await act(() => station.change({ grinder: { records: [aGrinder("niche", "Zero"), aGrinder("df64", "DF64")] } }));
  const [niche, df64] = station.grinder.records;
  const from = (id: string, name: string) => ({ ...saved(id), grinder: { name, burrs: name as BurrsId } });
  await act(() => shelf.useGrinder(niche!.id, niche!.burrsIn));
  await act(() =>
    station.change({ history: { of: { [HUILA.id]: [from("a", "df64"), from("b", "niche"), saved("c")] } } }),
  );
  expect(tasting.last).toMatchObject({ id: "b" });
  await act(() => shelf.useGrinder(df64!.id, df64!.burrsIn));
  expect(tasting.last).toMatchObject({ id: "a" });
});
