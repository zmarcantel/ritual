// Which profile a drink is brewed with, and what its coffee needs with that one.

import { SEND_EVERY_MS } from "../station/limited.ts";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { settingsOf, withDrink, type DrinkKind } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { ProfileId, SavedProfile } from "../station/profiles.ts";
import { asOwn } from "./dial-in.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";

type Profile = NonNullable<CoffeeRecipe["profile"]>;
const profile = (title: string, temperature: number) => ({ title, steps: [{ temperature }] }) as unknown as Profile;
const ADAPTIVE = profile("Adaptive", 93);
const BLOOMING = profile("Blooming", 88);
const TURBO = profile("Turbo", 85);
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

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let shelf: Shelf;
let dispose: () => void;
/** Two coffees that were saved before drinks had a profile. */
const OLD = {
  chosen: HUILA.id,
  usual: HUILA.id,
  recipes: {
    [HUILA.id]: { dose: 18, targetYield: 36, temperature: 92, profile: ADAPTIVE },
    [KIENI.id]: { dose: 17, targetYield: 40, temperature: 90, profile: BLOOMING },
  },
  grinds: { [HUILA.id]: { without: "29" }, [KIENI.id]: { without: "33" } },
};
beforeEach(async () => {
  vi.useFakeTimers();
  station = createFakeStation({ coffees: { all: [HUILA, KIENI] }, store: { all: { shelf: OLD } } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    shelf = createShelf(station, kitchen, drink);
  });
  await act(() => undefined);
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
async function act(what: () => unknown) {
  await what();
  for (let time = 0; time < 4; time++) {
    flush();
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
  }
}
const loaded = () => {
  const [last] = station.commands.load.mock.lastCall ?? [];
  return last && [last.profile.title, last.profile.steps[0]?.temperature, last.dose, last.grind];
};
const titleOf = (id: CoffeeId, kind: DrinkKind) => shelf.recipeFor(id, kind, undefined)?.profile?.title;
const giveDrink = (kind: DrinkKind, its: Profile) =>
  act(() => kitchen.drinks.change((now) => withDrink(now, kind, { profile: asOwn(its) })));

test("the usual coffee's profile becomes the drinks', and only a coffee with another one keeps its own", () => {
  expect(settingsOf(kitchen.drinks.now, "espresso").profile?.profile.title).toBe("Adaptive");
  expect(settingsOf(kitchen.drinks.now, "flatWhite").profile).toBeUndefined();
  expect([shelf.ownProfileOf(HUILA.id), shelf.ownProfileOf(KIENI.id)?.title]).toEqual([undefined, "Blooming"]);
  // Nothing about either coffee has changed.
  expect(shelf.recipeOf(HUILA.id)).toEqual({ ...OLD.recipes[HUILA.id], grind: "29" });
  expect(shelf.recipeOf(KIENI.id)).toEqual({ ...OLD.recipes[KIENI.id], grind: "33" });
});

test("a drink has a profile, others have the espresso's, and a coffee's own one counts in every drink", async () => {
  await giveDrink("latte", TURBO);
  expect((["espresso", "flatWhite", "latte"] as const).map((kind) => titleOf(HUILA.id, kind))).toEqual([
    "Adaptive",
    "Adaptive",
    "Turbo",
  ]);
  expect((["espresso", "flatWhite", "latte"] as const).map((kind) => titleOf(KIENI.id, kind))).toEqual([
    "Blooming",
    "Blooming",
    "Blooming",
  ]);
});

test("a drink with another profile is made with that, and with what its coffee needs there", async () => {
  await giveDrink("latte", TURBO);
  await act(() => drink.become("latte"));
  // Nobody has dialed it in, so it's a start: the grind that's known, and as hot as the profile says.
  expect(loaded()).toEqual(["Turbo", 85, 18, "29"]);
  const better = { dose: 16, targetYield: 40, grind: "35", temperature: 86, profile: TURBO };
  await act(() => shelf.saveRecipe(better, "latte"));
  // It's still the drink's profile, and what was found for the other one is as it was.
  expect(shelf.ownProfileOf(HUILA.id)).toBeUndefined();
  await act(() => drink.become("espresso"));
  expect(loaded()).toEqual(["Adaptive", 92, 18, "29"]);
  await act(() => drink.become("latte"));
  expect(loaded()).toEqual(["Turbo", 86, 16, "35"]);
});

test("another profile that's saved is the coffee's own, and undo takes it back", async () => {
  const putBack = shelf.saveRecipe(
    { dose: 17, targetYield: 40, grind: "26", temperature: 88, profile: BLOOMING },
    "flatWhite",
  );
  await act(() => undefined);
  expect(shelf.ownProfileOf(HUILA.id)?.title).toBe("Blooming");
  expect(settingsOf(kitchen.drinks.now, "flatWhite").profile).toBeUndefined();
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 17, grind: "26" });
  await act(putBack);
  expect(shelf.ownProfileOf(HUILA.id)).toBeUndefined();
  expect(shelf.recipeOf(HUILA.id)).toEqual({ ...OLD.recipes[HUILA.id], grind: "29" });
});

test("back at a profile, its grind and dose are back too", async () => {
  await act(() =>
    shelf.changeRecipe(
      HUILA.id,
      { dose: 17, targetYield: 40, grind: "26", temperature: 88, profile: BLOOMING },
      "coffee",
    ),
  );
  expect(loaded()).toEqual(["Blooming", 88, 17, "26"]);
  const first = shelf.recipeOf(HUILA.id, asOwn(ADAPTIVE))!;
  expect(first).toMatchObject({ dose: 18, grind: "29", temperature: 92 });
  await act(() => shelf.changeRecipe(HUILA.id, first, "drink"));
  expect(loaded()).toEqual(["Adaptive", 92, 18, "29"]);
  expect(shelf.recipeOf(HUILA.id, asOwn(BLOOMING))).toMatchObject({ dose: 17, grind: "26" });
});

test("a grind that was found with a profile nobody saved isn't given to the saved one", async () => {
  const saved = shelf.recipeOf(HUILA.id)!;
  await act(() => shelf.saveRecipe({ ...saved, grind: "26" }, "espresso", { dialedWith: "Blooming" }));
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("29");
  expect(shelf.recipeOf(HUILA.id, asOwn(BLOOMING))?.grind).toBe("26");
});

test("choosing a profile brings back what the coffee needs with it, and otherwise leaves dose and grind alone", async () => {
  const pick = (title: string) => ({ id: title as ProfileId, title, temperature: 88 }) as unknown as SavedProfile;
  await act(() =>
    shelf.saveRecipe({ dose: 17, targetYield: 40, grind: "26", temperature: 87, profile: BLOOMING }, "espresso"),
  );
  await act(() => shelf.saveRecipe({ ...shelf.recipeOf(HUILA.id, asOwn(ADAPTIVE))!, profile: ADAPTIVE }, "espresso"));
  expect(shelf.ownProfileOf(HUILA.id)).toBeUndefined();
  vi.spyOn(station.profiles, "whole").mockImplementation((id) =>
    [BLOOMING, TURBO].find(({ title }) => title === (id as string)),
  );
  await act(() => shelf.useProfile(pick("Blooming")));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({
    dose: 17,
    grind: "26",
    targetYield: 40,
    temperature: 87,
  });
  await act(() => shelf.useProfile(pick("Turbo")));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ targetYield: expect.any(Number) as number });
});

test("what a coffee needs in a lungo was found with one profile too", async () => {
  const lungo = shelf.recipeFor(HUILA.id, "lungo", undefined)!;
  await act(() => shelf.saveRecipe({ ...lungo, grind: "31" }, "lungo"));
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)?.grind).toBe("31");
  await act(() => shelf.changeRecipe(HUILA.id, { ...lungo, grind: "26", profile: BLOOMING }, "coffee"));
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)?.grind).toBe("26");
});
