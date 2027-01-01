import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { aGrinder, aSetOfBurrs } from "../../test/grinders.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { WITHOUT_GRINDER } from "../kitchen/shelf-notes.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { NOT_RATED, type ShotId } from "../station/history.ts";
import { SEND_EVERY_MS } from "../station/limited.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { EarlierShot } from "../station/saved-shot.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";

const coffee = (id: string, name: string): Coffee => ({
  id: id as CoffeeId,
  name,
  roaster: "Northside",
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  look: undefined,
  bags: [],
  finished: undefined,
});
const HUILA = coffee("huila", "Huila");
const KIENI = coffee("kieni", "Kieni");
const profile = (title: string, more: object = {}) =>
  ({ title, steps: [{ name: "pour", temperature: 90 }], ...more }) as unknown as LoadedProfile["profile"];
const LOADED = { profile: profile("A profile"), targetYield: 36, dose: 18, grind: "2.4" } as LoadedProfile;
const made = (about: Partial<EarlierShot> = {}): EarlierShot => ({
  id: "before" as ShotId,
  madeAt: 1,
  recipe: { dose: 20, targetYield: 45, grind: "3.1", temperature: 90 },
  weight: 45,
  seconds: 30,
  rating: NOT_RATED,
  grinder: undefined,
  coffee: { id: undefined, name: "Huila", roaster: "Northside" },
  drink: undefined,
  profile: profile("Another"),
  ...about,
});

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let dispose: () => void;
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function settle() {
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  }
}
async function act(what: () => unknown) {
  await Promise.resolve(what());
  await settle();
}
type Answer = readonly EarlierShot[] | undefined;
/** Huila was made like this, the latest first, and Kieni never. */
async function begin(shots: Answer | Promise<Answer>) {
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] }, machine: { loaded: LOADED } });
  station.commands.askLatest.mockImplementation(async ({ id }) => (id === HUILA.id ? shots : []));
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
  });
  await settle();
}
const NICHE = aGrinder("niche", "Zero", { brand: "Niche" });
const DF64 = aGrinder("df64", "DF64", { burrs: [aSetOfBurrs("stock"), aSetOfBurrs("ssp")] });
const withGrinder = () =>
  act(async () => {
    station.change({ grinder: { records: [NICHE, DF64] } });
    flush();
    await shelf.useGrinder(NICHE.id, NICHE.burrsIn);
  });

test("a coffee without settings shows its last shot's, and has them once it's chosen", async () => {
  await begin([made()]);
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 20, targetYield: 45, grind: "3.1" });
  expect(shelf.recipeOf(KIENI.id)).toBeUndefined();
  // Nobody has chosen it, so nothing is saved.
  expect(kitchen.shelf.now.recipes).toEqual({});

  await act(() => shelf.choose(HUILA.id));
  expect(station.commands.load).toHaveBeenCalledExactlyOnceWith({
    profile: profile("Another"),
    targetYield: 45,
    dose: 20,
    grind: "3.1",
  });
  expect(kitchen.shelf.now.recipes[HUILA.id]).toMatchObject({ dose: 20, targetYield: 45, dialedWith: "Another" });
  expect(kitchen.shelf.now.grinds[HUILA.id]).toEqual({ [WITHOUT_GRINDER]: "3.1" });
});

test("somebody's own settings stay, and nothing of the shot's comes with them", async () => {
  await begin([made()]);
  await act(() => shelf.saveRecipe({ ...shelf.current, dose: 17 }, "espresso", { coffee: HUILA.id }));
  await act(() => shelf.choose(HUILA.id));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 17 });
  expect(kitchen.shelf.now.recipes[HUILA.id]).toMatchObject({ dose: 17 });
  expect(kitchen.shelf.now.dialIns).toEqual({});
});

test("a grind counts only for the grinder that it was made on", async () => {
  await begin([made({ grinder: { name: "Niche Zero", burrs: undefined } })]);
  await withGrinder();
  await act(() => shelf.choose(HUILA.id));
  expect(kitchen.shelf.now.grinds[HUILA.id]).toEqual({ niche: "3.1" });
  expect([shelf.isNewToGrinder, shelf.isGrinderUnknown]).toEqual([false, false]);
  dispose();

  await begin([made({ grinder: { name: "DF64", burrs: aSetOfBurrs("ssp").id } })]);
  await withGrinder();
  await act(() => shelf.choose(HUILA.id));
  expect(kitchen.shelf.now.grinds[HUILA.id]).toEqual({ ssp: "3.1" });
  expect([shelf.isNewToGrinder, shelf.isGrinderUnknown]).toEqual([true, false]);
  // No other coffee was on both, so there's nothing to guess from.
  expect(shelf.guessedGrind).toBeUndefined();
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ dose: 20, grind: null }));
});

test("without a grinder in the shot, or with one that nobody knows, its grind is only a guess", async () => {
  for (const grinder of [undefined, { name: "An old one", burrs: undefined }]) {
    await begin([made({ grinder })]);
    await withGrinder();
    await act(() => shelf.choose(HUILA.id));
    expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ grind: "3.1" }));
    expect([shelf.isNewToGrinder, shelf.isGrinderUnknown, shelf.guessedGrind]).toEqual([true, true, "3.1"]);
    dispose();
  }
});

test("a cleaning, and a shot that doesn't say enough, are passed over", async () => {
  const empty = made({ recipe: { dose: undefined, targetYield: 36, grind: undefined, temperature: undefined } });
  await begin([made({ profile: profile("Flush", { beverage_type: "cleaning" }) }), empty, made()]);
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 20, targetYield: 45 });
});

test("when Decaid doesn't answer, it's made like the last one", async () => {
  await begin(undefined);
  await act(() => shelf.choose(HUILA.id));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 36, grind: "2.4" });
});

test("somebody who chooses before the answer gets the last shot's settings too", async () => {
  const { promise, resolve: answer } = Promise.withResolvers<Answer>();
  await begin(promise);
  await act(() => shelf.choose(HUILA.id));
  expect(shelf.chosen).toBeUndefined();
  await act(() => answer([made()]));
  expect(shelf.chosen?.id).toBe(HUILA.id);
  expect(kitchen.shelf.now.recipes[HUILA.id]).toMatchObject({ dose: 20 });
  expect(station.commands.askLatest.mock.calls.filter(([{ id }]) => id === HUILA.id)).toHaveLength(1);
});

test("what somebody turns right after choosing a coffee stays, whether its settings are still looked for or sent", async () => {
  const { promise, resolve: answer } = Promise.withResolvers<Answer>();
  await begin(promise);
  const loaded = Promise.withResolvers<{ readonly type: "done" }>();
  station.commands.load.mockReturnValueOnce(loaded.promise);
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.recipe.change({ grind: "2.3" }));
  await act(() => answer([made()]));
  expect(station.commands.load).toHaveBeenCalledOnce();
  await act(() => drink.recipe.change({ temperature: 91 }));
  station.commands.changeRecipe.mockClear();
  await act(() => loaded.resolve({ type: "done" }));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ grind: "2.3", temperature: 91 });
  // It's for this drink. The coffee's own is still its last shot's.
  expect(kitchen.shelf.now.grinds[HUILA.id]).toEqual({ [WITHOUT_GRINDER]: "3.1" });
});

test("what's turned stays too when it's still on its way while the settings land", async () => {
  await begin([made()]);
  const done = { type: "done" } as const;
  const loaded = Promise.withResolvers<typeof done>();
  const turned = Promise.withResolvers<typeof done>();
  station.commands.load.mockReturnValueOnce(loaded.promise);
  station.commands.changeRecipe.mockReturnValueOnce(turned.promise);
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.recipe.change({ grind: "2.3" }));
  expect(station.commands.changeRecipe).toHaveBeenCalledOnce();
  await act(() => loaded.resolve(done));
  await act(() => turned.resolve(done));
  // Decaid may have heard the first one before the settings, so it has to hear it again.
  expect(station.commands.changeRecipe.mock.calls).toEqual([[{ grind: "2.3" }], [{ grind: "2.3" }]]);
});
