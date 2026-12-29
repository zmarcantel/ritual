import { expect, test } from "vitest";
import {
  aboutDrink,
  FIRST_DRINKS,
  hasOwnShot,
  likeOrNot,
  madeLately,
  readDrinks,
  settingsOf,
  STANDARD_DRINKS,
  withDrink,
  withoutDrink,
  type OwnDrinkId,
} from "./drinks.ts";
import { grams } from "./units.ts";

const MINE = "mine" as OwnDrinkId;
const { shot: _, ...likeLatte } = FIRST_DRINKS.of.latte;
const WITH_MINE = {
  ...FIRST_DRINKS,
  chosen: MINE,
  own: [{ ...likeLatte, shot: { ratio: 2.5 }, id: MINE, name: "Morning Latte", like: "latte" as const }],
};

test("what was kept comes back, also from before there were so many drinks", () => {
  const kept: unknown = JSON.parse(JSON.stringify(likeOrNot(madeLately(WITH_MINE, MINE), "cortado")));
  expect(readDrinks(kept as never)).toMatchObject({
    chosen: MINE,
    favorites: ["cortado"],
    lately: [MINE],
    own: [{ name: "Morning Latte", like: "latte", shot: { ratio: 2.5 } }],
  });
  const old = readDrinks({ chosen: "latte", of: { latte: { milk: 200 } } });
  expect([old.chosen, old.of.latte.milk, old.of.cortado.milk]).toEqual(["latte", 200, 40]);
  // Somebody turned it off, and that's not the same as never having said.
  expect(hasOwnShot(readDrinks({ of: { lungo: { shot: {} } } }).of.lungo.shot)).toBe(false);
  expect(readDrinks({ chosen: "gone", favorites: ["gone", 7] })).toMatchObject({ chosen: "espresso", favorites: [] });
});

test("one of somebody's own is strong or mild by how much milk it has", () => {
  expect(aboutDrink(WITH_MINE, MINE)).toMatchObject({ name: "Morning Latte", section: "mild", adds: "milk" });
  const less = withDrink(WITH_MINE, MINE, { milk: grams(60) });
  expect(aboutDrink(less, MINE).section).toBe("strong");
  expect(less.of).toEqual(WITH_MINE.of);
});

test("a cup is never more than full", () => {
  for (const kind of [...STANDARD_DRINKS, MINE]) {
    const { coffee, water, milk, foam } = aboutDrink(WITH_MINE, kind).cup;
    expect([kind, coffee + water + milk + foam <= 1.000_001]).toEqual([kind, true]);
  }
});

test("without a drink that was chosen, it's the one that it was made from", () => {
  const without = withoutDrink(likeOrNot(madeLately(WITH_MINE, MINE), MINE), MINE);
  expect(without).toMatchObject({ chosen: "latte", own: [], favorites: [], lately: [] });
  expect(settingsOf(without, MINE)).toEqual(FIRST_DRINKS.of.espresso);
});

test("every drink that was made is remembered once, the latest first", () => {
  const all = [...STANDARD_DRINKS, "espresso" as const].reduce(madeLately, FIRST_DRINKS);
  expect(all.lately).toHaveLength(STANDARD_DRINKS.length);
  expect(all.lately.slice(0, 2)).toEqual(["espresso", "hotChocolate"]);
});
