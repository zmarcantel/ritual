import { SEND_EVERY_MS } from "../station/limited.ts";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { aGrinder, aSetOfBurrs } from "../../test/grinders.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { WITHOUT_GRINDER, type CoffeeRecipe } from "../kitchen/shelf-notes.ts";
import type { Bag, BagId, Coffee, CoffeeId } from "../station/coffees.ts";
import type { LoadedProfile } from "../station/machine.ts";
import type { ShotId } from "../station/history.ts";
import type { ProfileId, SavedProfile } from "../station/profiles.ts";
import type { Shot } from "../station/shots.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createShelf, type Shelf } from "./shelf.ts";

const bag = (id: string, left: number): Bag => ({
  id: id as BagId,
  size: 250,
  left,
  roastedAt: undefined,
  roastLevel: undefined,
});
const coffee = (id: string, name: string, roaster: string, ...bags: Bag[]): Coffee => ({
  id: id as CoffeeId,
  name,
  roaster,
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags,
  finished: undefined,
  look: undefined,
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
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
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

test("a renamed roaster is renamed for all of its coffees, also a removed one, and for the shots from before", async () => {
  const gift = coffee("gift", "Gift", "northside.");
  await act(() => station.change({ coffees: { all: [HUILA, KIENI], removed: [gift] } }));
  await act(() => shelf.renameRoaster("Northside", "Northside Co"));
  expect(station.commands.changeCoffee.mock.calls).toEqual([
    [HUILA.id, { roaster: "Northside Co" }],
    [gift.id, { roaster: "Northside Co" }],
  ]);
  const renamed = [HUILA, gift].map((each) => ({ ...each, roaster: "Northside Co" }));
  await act(() => station.change({ coffees: { all: [renamed[0]!, KIENI], removed: [renamed[1]!] } }));
  const before = { id: undefined, name: "Huila", roaster: "Northside" };
  expect(shelf.naming.now(before)).toEqual({ name: "Huila", roaster: "Northside Co" });
  expect(shelf.naming.coffeeOf(before)?.id).toBe(HUILA.id);
  // One that nobody has any more still counts for the same roaster.
  expect(shelf.naming.now({ ...before, name: "Gift" }).roaster).toBe("Northside Co");
  expect(shelf.naming.coffeeOf({ ...before, name: "Gift" })).toBeUndefined();
  expect(shelf.naming.asked(renamed[0]!).older).toEqual([
    { name: "Huila", roaster: "Northside" },
    { name: "Huila", roaster: "northside." },
  ]);
});

test("a roaster that wasn't renamed everywhere isn't noted, and can be tried again", async () => {
  station.commands.changeCoffee.mockResolvedValueOnce({ type: "refused", reason: "no" });
  expect(await act(() => shelf.renameRoaster("Northside", "Northside Co"))).toMatchObject({ type: "refused" });
  expect(kitchen.renames.now.roasters).toEqual({});
});

test("a corrected coffee keeps its shots, and its roaster is renamed only if that has no others", async () => {
  await act(() => shelf.correct(HUILA.id, { name: "Huila Washed", roaster: "Northside Co" }));
  expect(kitchen.renames.now).toEqual({
    roasters: { Northside: "Northside Co" },
    coffees: { "Northside Co": { Huila: "Huila Washed" } },
  });
  const other = coffee("other", "Other", "Harbor");
  await act(() => station.change({ coffees: { all: [HUILA, KIENI, other] } }));
  await act(() => shelf.correct(KIENI.id, { roaster: "Onyx" }));
  expect(kitchen.renames.now.roasters).toEqual({ Northside: "Northside Co" });
});

test("a shot counts by its coffee's id, or else by both names", () => {
  const { coffeeOf } = shelf.naming;
  expect(coffeeOf({ id: undefined, name: "huila ", roaster: "northside" })?.id).toBe(HUILA.id);
  expect(coffeeOf({ id: undefined, name: "Huila", roaster: "Harbor" })).toBeUndefined();
  expect(coffeeOf({ id: KIENI.id, name: "Huila", roaster: "Northside" })?.id).toBe(KIENI.id);
  expect(coffeeOf({ id: "removed" as CoffeeId, name: "Huila", roaster: "Northside" })).toBeUndefined();
});

test("a coffee brings its recipe, and says so to Decaid", async () => {
  expect(shelf.chosen).toBeUndefined();
  expect(station.commands.brewWith).not.toHaveBeenCalled();
  await act(() => shelf.choose(HUILA.id));
  // It had none, so it's made as what's set now.
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, targetYield: 36, grind: "2.4", profile: LOADED.profile });
  expect(station.commands.load).not.toHaveBeenCalled();
  expect(station.commands.brewWith).toHaveBeenLastCalledWith({
    coffee: { id: "huila", name: "Huila", roaster: "Northside", bagId: "old" },
  });
  const recipe = { dose: 17, targetYield: 43, temperature: 94, profile: LOADED.profile };
  await act(() =>
    kitchen.shelf.change((now) => ({
      ...now,
      recipes: { ...now.recipes, [KIENI.id]: recipe },
      grinds: { ...now.grinds, [KIENI.id]: { [WITHOUT_GRINDER]: "2.2" } },
    })),
  );
  await act(() => shelf.choose(KIENI.id));
  expect(station.commands.load).toHaveBeenCalledExactlyOnceWith({
    profile: LOADED.profile,
    targetYield: 43,
    dose: 17,
    grind: "2.2",
  });
});

test("a profile doesn't bring its own yield to a coffee that has one, nor its temperature if it's that coffee's", async () => {
  const saved = (title: string) =>
    ({ id: title as ProfileId, title, temperature: 93, targetYield: 36 }) as unknown as SavedProfile;
  // Without a coffee, there's nothing better than the profile's own.
  await act(() => shelf.useProfile(saved("A profile")));
  expect(station.commands.changeRecipe).not.toHaveBeenCalled();
  await act(() =>
    kitchen.shelf.change((now) => ({
      ...now,
      chosen: HUILA.id,
      recipes: { [HUILA.id]: { dose: 18, targetYield: 40, temperature: 90, profile: LOADED.profile } },
    })),
  );
  await act(() => shelf.useProfile(saved("A profile")));
  expect(station.commands.useProfile).toHaveBeenLastCalledWith("A profile");
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ targetYield: 40, temperature: 90 });
  await act(() => shelf.useProfile(saved("Another")));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ targetYield: 40 });

  station.commands.useProfile.mockResolvedValueOnce({ type: "unreachable" });
  station.commands.changeRecipe.mockClear();
  expect(await act(() => shelf.useProfile(saved("Another")))).toEqual({ type: "unreachable" });
  expect(station.commands.changeRecipe).not.toHaveBeenCalled();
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

test("a coffee without an open bag gets one without a weight, which nobody sees before its first shot", async () => {
  const { addBag, changeBag, brewWith } = station.commands;
  const opened: Bag = {
    id: "new bag" as BagId,
    size: undefined,
    left: undefined,
    roastedAt: undefined,
    roastLevel: undefined,
  };
  const open = { ...KIENI, bags: [opened] };
  await act(() => shelf.choose(HUILA.id));
  expect(addBag).not.toHaveBeenCalled();
  expect(shelf.hasNoBag).toBe(false);

  await act(() => shelf.choose(KIENI.id));
  expect(addBag).toHaveBeenCalledExactlyOnceWith("kieni", {});
  await act(() => station.change({ coffees: { all: [HUILA, open] } }));
  expect(brewWith).toHaveBeenLastCalledWith(
    expect.objectContaining({ coffee: expect.objectContaining({ id: "kieni", bagId: "new bag" }) }),
  );
  expect(shelf.bagsOf(open)).toEqual([]);
  expect(shelf.hasNoBag).toBe(true);
  await act(() => shelf.countBags(false));
  expect(shelf.hasNoBag).toBe(false);
  await act(() => shelf.countBags(true));

  await pull();
  expect(shelf.bagsOf(open)).toEqual([opened]);
  expect(shelf.hasNoBag).toBe(false);
  await act(() => drink.startNew());
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.choose(KIENI.id));
  expect(addBag).toHaveBeenCalledOnce();
  expect(changeBag).not.toHaveBeenCalled();
});

test("a new bag takes the place of the one that nobody has seen", async () => {
  const { addBag, changeBag } = station.commands;
  const opened: Bag = {
    id: "new bag" as BagId,
    size: undefined,
    left: undefined,
    roastedAt: undefined,
    roastLevel: undefined,
  };
  const open = { ...KIENI, bags: [opened] };
  await act(() => shelf.choose(KIENI.id));
  await act(() => station.change({ coffees: { all: [HUILA, open] } }));
  await act(() => shelf.addBag(open, { size: 250 }, undefined));
  expect(addBag).toHaveBeenCalledOnce();
  expect(changeBag).toHaveBeenCalledExactlyOnceWith("new bag", { size: 250, left: 250 });
  expect(shelf.bagsOf(open).map(({ id }) => id)).toEqual(["new bag"]);
  expect(shelf.isBagFresh).toBe(true);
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
  await act(() => shelf.saveRecipe(shelf.current, "espresso"));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ grind: "2.3", targetYield: 40 });
  await act(() => shelf.choose(KIENI.id));
  await act(() => shelf.backToUsual());
  expect(shelf.chosen?.name).toBe("Huila");
});

test("a coffee that's removed goes out of the next shots, and out of a cleaning's way", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => shelf.remove(HUILA));
  expect(station.commands.brewWith).toHaveBeenLastCalledWith({ coffee: null });
  await act(() => shelf.saveRecipe(shelf.current, "espresso"));

  const recipe = { dose: 17, targetYield: 43, temperature: 94, profile: LOADED.profile };
  await act(() =>
    kitchen.shelf.change((now) => ({
      ...now,
      recipes: { [KIENI.id]: recipe },
      grinds: { [KIENI.id]: { [WITHOUT_GRINDER]: "2.2" } },
    })),
  );
  await act(() => station.change({ machine: { profile: { isForDrinking: false } } }));
  await act(() => shelf.choose(KIENI.id));
  expect(station.commands.load).not.toHaveBeenCalled();
  expect(kitchen.cleanings.now.recipe).toMatchObject({ profile: LOADED.profile, dose: 17, grind: "2.2" });
});

const NICHE = aGrinder("niche", "Zero", { brand: "Niche" });
const DF64 = aGrinder("df64", "DF64", {
  burrs: [aSetOfBurrs("stock"), aSetOfBurrs("ssp")],
  burrsIn: aSetOfBurrs("stock").id,
  step: 1,
});
const grinds = () => kitchen.shelf.now.grinds;
const ground = (grind: string) => act(() => station.change({ machine: { recipe: { grind } } }));

test("each grinder has its own grind for each coffee, and the first one has what was known before", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => station.change({ grinder: { records: [NICHE, DF64] } }));
  // Decaid can have records of grinders that somebody doesn't have any more.
  expect(shelf.grinder).toBeUndefined();
  await act(() => shelf.useGrinder(NICHE.id, NICHE.burrsIn));
  expect(station.commands.changeRecipe).not.toHaveBeenCalled();
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.4");
  expect(shelf.isNewToGrinder).toBe(false);
  expect(station.commands.brewWith).toHaveBeenLastCalledWith({
    coffee: expect.anything(),
    grinder: { id: "niche", name: "Niche Zero", burrs: "", burrsId: "niche" },
  });

  await act(() => shelf.useGrinder(DF64.id, DF64.burrsIn));
  // 2.4 would mean something else there, and there's nothing to guess from.
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ grind: null });
  expect([shelf.isNewToGrinder, shelf.guessedGrind]).toEqual([true, undefined]);
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ dose: 18, grind: undefined });
  await ground("24");
  await act(() =>
    station.change({ shots: { latest: { ...shot("over"), recipe: { ...shot("over").recipe!, grind: "24" } } } }),
  );
  expect(shelf.isNewToGrinder).toBe(false);
  expect(grinds()[HUILA.id]).toEqual({ [WITHOUT_GRINDER]: "2.4", niche: "2.4", stock: "24" });

  await act(() => shelf.useGrinder(NICHE.id, NICHE.burrsIn));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ grind: "2.4" });
});

test("another coffee on a grinder that it was never on gets a guess", async () => {
  await act(() => station.change({ grinder: { records: [NICHE, DF64] } }));
  await act(() => shelf.useGrinder(DF64.id, DF64.burrsIn));
  const recipe = { dose: 18, targetYield: 36, temperature: 93, profile: undefined };
  await act(() =>
    kitchen.shelf.change((now) => ({
      ...now,
      recipes: { [HUILA.id]: recipe, [KIENI.id]: recipe },
      grinds: { [HUILA.id]: { niche: "2.4", stock: "24" }, [KIENI.id]: { niche: "2.2" } },
    })),
  );
  await act(() => shelf.choose(KIENI.id));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith(expect.objectContaining({ grind: "22" }));
  expect([shelf.isNewToGrinder, shelf.guessedGrind]).toEqual([true, "22"]);
});

test("other burrs are another grind too, and Decaid hears which are in", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => station.change({ grinder: { records: [DF64] } }));
  await act(() => shelf.useGrinder(DF64.id, DF64.burrsIn));
  await act(() => shelf.useGrinder(DF64.id, DF64.burrs[1]!.id));
  expect(station.commands.changeGrinder).toHaveBeenCalledExactlyOnceWith(
    "df64",
    expect.objectContaining({ burrsIn: "ssp" }),
  );
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith({ grind: null });
});

test("without its grinder, a coffee keeps the grind that it had", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => station.change({ grinder: { records: [NICHE] } }));
  await act(() => shelf.useGrinder(NICHE.id, NICHE.burrsIn));
  await act(() => shelf.removeGrinder(NICHE.id));
  await act(() => station.change({ grinder: { records: [] } }));
  expect(shelf.recipeOf(HUILA.id)?.grind).toBe("2.4");
  expect(station.commands.brewWith).toHaveBeenLastCalledWith({ coffee: expect.anything(), grinder: null });
});

test("a record that another app changed is asked about once, and again if it changes again", async () => {
  await act(() => station.change({ grinder: { records: [NICHE] } }));
  expect([shelf.unsettled, shelf.asksToSettle]).toEqual([undefined, false]);
  const changed = (model: string) => ({ ...NICHE, changedElsewhere: { model } });
  await act(() => station.change({ grinder: { records: [changed("Mignon")] } }));
  expect(shelf.asksToSettle).toBe(true);
  await act(() => shelf.settleLater());
  expect([shelf.unsettled?.id, shelf.asksToSettle]).toEqual(["niche", false]);
  await act(() => station.change({ grinder: { records: [changed("Duo")] } }));
  expect(shelf.asksToSettle).toBe(true);
});

test("a lungo has its own ratio with every coffee, and what's saved for it leaves the coffee's recipe alone", async () => {
  station.commands.changeRecipe.mockImplementation(async (change) => {
    await Promise.resolve();
    station.change({ machine: { recipe: { ...station.machine!.recipe!, ...change } as never } });
    return { type: "done" };
  });
  station.commands.load.mockImplementation(async ({ dose, targetYield, grind }) => {
    await Promise.resolve();
    const recipe = { dose, targetYield, grind: grind ?? undefined, temperature: 93 };
    station.change({ machine: { recipe: recipe as never } });
    return { type: "done" };
  });
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.become("lungo"));
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ dose: 18, targetYield: 54 }));
  expect(drink.recipe.was("targetYield")).toBeUndefined();
  // It was better with a little less, and coarser.
  const better = { ...shelf.current, targetYield: 48, grind: "2.8" };
  await act(() => shelf.saveRecipe(better, "lungo"));
  expect(shelf.recipeOf(HUILA.id)).toMatchObject({ targetYield: 36, grind: "2.4" });
  expect(shelf.recipeFor(HUILA.id, "lungo", undefined)).toMatchObject({ targetYield: 48, grind: "2.8" });
  await act(() => shelf.choose(KIENI.id));
  // It has no recipe yet, so it's made like the last coffee, but not like its lungo.
  expect(shelf.recipeOf(KIENI.id)).toMatchObject({ targetYield: 36 });
  expect(shelf.recipeFor(KIENI.id, "lungo", undefined)).toMatchObject({ targetYield: 54 });
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.become("flatWhite"));
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ targetYield: 36, grind: "2.4" }));
  const times = station.commands.load.mock.calls.length;
  await act(() => drink.become("latte"));
  expect(station.commands.load).toHaveBeenCalledTimes(times);
});

test("without a coffee, the way back from a lungo is known too", async () => {
  await act(() => drink.become("lungo"));
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ targetYield: 54 }));
  await act(() => drink.become("espresso"));
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ targetYield: 36 }));
});

test("a shot that's pulled stays what it was, whatever the drink becomes", async () => {
  await act(() => shelf.choose(HUILA.id));
  await act(() => drink.become("cortado"));
  await pull();
  const times = station.commands.load.mock.calls.length;
  await act(() => drink.become("lungo"));
  expect(drink.stage).toBe("done");
  expect(station.commands.load).toHaveBeenCalledTimes(times);
  await act(() => drink.startNew());
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ targetYield: 54 }));
});

test("a coffee's recipe can be changed without making it, and the next drink with it is made like that", async () => {
  await act(() => shelf.choose(HUILA.id));
  const recipe = shelf.recipeOf(HUILA.id)!;
  // Turned for this drink, so it has nothing to do with the grind.
  await act(() => drink.recipe.change({ dose: 19 }));
  await act(() => shelf.changeRecipe(HUILA.id, { ...recipe, grind: "31" }, "drink"));
  expect(shelf.recipeOf(HUILA.id)).toEqual({ ...recipe, grind: "31" });
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ grind: "31" }));
  expect(station.commands.changeRecipe).toHaveBeenLastCalledWith(expect.objectContaining({ dose: 19 }));

  // One that isn't in use changes nothing in the machine.
  const times = station.commands.load.mock.calls.length;
  await act(() => shelf.changeRecipe(KIENI.id, { ...recipe, grind: "12" }, "drink"));
  expect(shelf.recipeOf(KIENI.id)?.grind).toBe("12");
  expect(station.commands.load).toHaveBeenCalledTimes(times);

  // With a shot in the cup, it waits for the next drink.
  await pull();
  await act(() => shelf.changeRecipe(HUILA.id, { ...recipe, grind: "30" }, "drink"));
  expect(station.commands.load).toHaveBeenCalledTimes(times);
  await act(() => drink.startNew());
  expect(station.commands.load).toHaveBeenLastCalledWith(expect.objectContaining({ grind: "30" }));
});

test("a temperature that was saved without its profile gets to the machine", async () => {
  const profile = { title: "A profile", steps: [{ temperature: 90 }, { temperature: 86 }] };
  const recipe = { dose: 18, targetYield: 36, temperature: 92, profile };
  await act(() =>
    kitchen.shelf.change((now) => ({ ...now, recipes: { [HUILA.id]: recipe as unknown as CoffeeRecipe } })),
  );
  await act(() => shelf.choose(HUILA.id));
  const steps = [{ temperature: 92 }, { temperature: 88 }];
  expect(station.commands.load).toHaveBeenLastCalledWith(
    expect.objectContaining({ profile: { title: "A profile", steps } }),
  );
});

test("a long list starts with the last three, then the most brewed of the others, and the one in use is in neither", async () => {
  const all = ["A", "B", "C", "D", "E", "F"].map((name) => coffee(name, name, "Onyx"));
  const brewed = ["A", "B", "C", "B", "D", "F", "E", "E", "E", "A"];
  const brewedLately = brewed.map((name) => ({ id: name as CoffeeId, name, roaster: "Onyx" }));
  await act(() => station.change({ coffees: { all }, history: { brewedLately } }));
  const first = () => {
    const { recently, most } = shelf.brewedFirst;
    return [recently, most].map((coffees) => coffees.map(({ name }) => name).join(""));
  };
  expect(first()).toEqual(["ABC", "EDF"]);
  await act(() => shelf.choose("A" as CoffeeId));
  expect(first()).toEqual(["BCD", "EF"]);
});
