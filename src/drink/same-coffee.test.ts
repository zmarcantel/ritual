import { expect, test } from "vitest";
import { namesNow, NO_RENAMES, withRoaster } from "../kitchen/renames.ts";
import type { Coffee, CoffeeId, CoffeeNames } from "../station/coffees.ts";
import { planFor, type SameAnswers } from "./same-coffee.ts";

const coffee = (roaster: string, name: string): Coffee => ({
  id: name as CoffeeId,
  roaster,
  name,
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags: [],
});
const FRIEND = coffee("Creature Coffee", "Friend Blend");
const here = [FRIEND, coffee("Creature Coffee", "Flirty Bird"), coffee("Onyx", "Geometry")];
const removed = [coffee("Harbor", "Kieni")];
const plan = (typed: CoffeeNames, answers: SameAnswers = {}, renames = NO_RENAMES) =>
  planFor(typed, answers, {
    here,
    removed,
    naming: {
      now: (names) => namesNow(renames, [...here, ...removed], names),
      coffeeOf: () => undefined,
      asked: (each) => ({ ...each, older: [] }),
    },
  });
const typed = { roaster: "Creature Coffee Co", name: "Easy Peasy" };

test("a roaster that's like one that's there is asked about, and one that's only spelled otherwise isn't", () => {
  expect(plan(typed)).toMatchObject({ type: "ask", question: { about: "roaster", known: "Creature Coffee" } });
  const add = { type: "add", renames: undefined, coffee: undefined };
  expect(plan({ roaster: "creature coffee.", name: "Easy Peasy" })).toEqual({
    ...add,
    names: { roaster: "Creature Coffee", name: "Easy Peasy" },
  });
  expect(plan({ roaster: "Novel", name: "Rogue" })).toEqual({ ...add, names: { roaster: "Novel", name: "Rogue" } });
  // Its shots are still counted.
  expect(plan({ roaster: "Harbor Coffee", name: "Gedeb" })).toMatchObject({ type: "ask", question: { coffees: [] } });
});

test("each answer about the roaster", () => {
  const add = { type: "add", coffee: undefined };
  expect(plan(typed, { roaster: "keep" })).toEqual({
    ...add,
    renames: undefined,
    names: { roaster: "Creature Coffee", name: "Easy Peasy" },
  });
  expect(plan(typed, { roaster: "change" })).toEqual({ ...add, renames: "Creature Coffee", names: typed });
  expect(plan(typed, { roaster: "different" })).toEqual({ ...add, renames: undefined, names: typed });
});

test("a coffee is only like one from the same roaster, and both can be asked about", () => {
  const name = "Friend Blend Espresso";
  const both = { roaster: "Creature Coffee Co", name };
  expect(plan({ roaster: "Onyx", name })).toMatchObject({ type: "add", coffee: undefined });
  expect(plan(both, { roaster: "different" })).toMatchObject({ type: "add", coffee: undefined });
  expect(plan(both, { roaster: "change" })).toMatchObject({
    type: "ask",
    question: { about: "coffee", known: "Friend Blend", answers: ["keep", "change", "different"] },
  });
  expect(plan(both, { roaster: "change", coffee: "keep" })).toEqual({
    type: "add",
    renames: "Creature Coffee",
    names: { roaster: "Creature Coffee Co", name: "Friend Blend" },
    coffee: FRIEND,
  });
  expect(plan(both, { roaster: "keep", coffee: "change" })).toEqual({
    type: "add",
    renames: undefined,
    names: { roaster: "Creature Coffee", name },
    coffee: FRIEND,
  });
  expect(plan(both, { roaster: "keep", coffee: "different" })).toMatchObject({ names: { name }, coffee: undefined });
});

test("one roaster can't have two coffees with the same name", () => {
  const same = { roaster: "Creature Coffee Co", name: "friend blend" };
  expect(plan(same, { roaster: "keep" })).toMatchObject({ type: "ask", question: { answers: ["keep"] } });
});

test("a roaster's older name is known, and isn't asked about again", () => {
  const renames = withRoaster(NO_RENAMES, here, "Critter", "Creature Coffee");
  expect(plan({ roaster: "Critter", name: "Easy Peasy" }, {}, renames)).toMatchObject({
    type: "add",
    names: { roaster: "Creature Coffee" },
  });
});
