import { expect, test } from "vitest";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { byRoaster, mostOf, recentOf } from "./coffee-order.ts";

const coffee = (roaster: string, name: string): Coffee => ({
  id: `${roaster} ${name}` as CoffeeId,
  roaster,
  name,
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags: [],
  finished: undefined,
  look: undefined,
});
const names = (coffees: readonly Coffee[]) => coffees.map(({ name }) => name);

test("coffees go by roaster, then by name, and those without a roaster come last", () => {
  const all = [coffee("", "Gift"), coffee("onyx", "Tropical"), coffee("Harbor", "Kieni"), coffee("Onyx", "Geometry")];
  expect(names(byRoaster(all))).toEqual(["Kieni", "Geometry", "Tropical", "Gift"]);
});

test("the three that were brewed the most come first, and one that wasn't brewed isn't among them", () => {
  const all = ["A", "B", "C", "D", "E"].map((name) => coffee("Onyx", name));
  const brewed = ["D", "B", "B", "B", "C", "D", "A"].map((name) => all.find((each) => each.name === name));
  expect(names(mostOf(all, brewed))).toEqual(["B", "D", "A"]);
  expect(names(mostOf(all, brewed.slice(0, 1)))).toEqual(["D"]);
  expect(mostOf(all, [])).toEqual([]);
});

test("the last three that were brewed come first, each once, and a shot without a known coffee doesn't count", () => {
  const [a, b, c, d] = ["A", "B", "C", "D"].map((name) => coffee("Onyx", name));
  expect(names(recentOf([c, undefined, c, a, c, d, b]))).toEqual(["C", "A", "D"]);
  expect(recentOf([])).toEqual([]);
});
