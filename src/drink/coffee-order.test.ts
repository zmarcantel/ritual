import { expect, test } from "vitest";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import type { BrewedCoffee } from "../station/history.ts";
import { byRoaster, mostOf } from "./coffee-order.ts";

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
});
const names = (coffees: readonly Coffee[]) => coffees.map(({ name }) => name);
const shots = (times: number, shot: Partial<BrewedCoffee>): BrewedCoffee[] =>
  Array.from({ length: times }, () => ({ id: undefined, name: "", roaster: "", ...shot }));

test("coffees go by roaster, then by name, and those without a roaster come last", () => {
  const all = [coffee("", "Gift"), coffee("onyx", "Tropical"), coffee("Harbor", "Kieni"), coffee("Onyx", "Geometry")];
  expect(names(byRoaster(all))).toEqual(["Kieni", "Geometry", "Tropical", "Gift"]);
});

test("the three that were brewed the most come first, and one that wasn't brewed isn't among them", () => {
  const all = ["A", "B", "C", "D", "E"].map((name) => coffee("Onyx", name));
  const brewed = ["D", "B", "B", "B", "C", "D", "A"].flatMap((name) => shots(1, { name, roaster: "Onyx" }));
  expect(names(mostOf(all, brewed))).toEqual(["B", "D", "A"]);
  expect(names(mostOf(all, brewed.slice(0, 1)))).toEqual(["D"]);
  expect(mostOf(all, [])).toEqual([]);
});

test("a shot counts by its coffee's id, or else by both names", () => {
  const all = [coffee("Onyx", "House"), coffee("Harbor", "House")];
  const brewed = [
    ...shots(1, { name: "house ", roaster: "harbor" }),
    // Renamed since.
    ...shots(2, { id: all[0]!.id, name: "Old name", roaster: "Harbor" }),
    ...shots(5, { id: "removed" as CoffeeId, name: "House", roaster: "Harbor" }),
  ];
  expect(mostOf(all, brewed).map(({ roaster }) => roaster)).toEqual(["Onyx", "Harbor"]);
});
