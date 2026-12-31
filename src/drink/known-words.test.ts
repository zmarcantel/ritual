import { expect, test } from "vitest";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { knownWords, mostWritten } from "./known-words.ts";

const coffee = (about: Partial<Coffee>): Coffee => ({
  id: "a" as CoffeeId,
  name: "",
  roaster: "",
  country: undefined,
  region: undefined,
  variety: [],
  processing: undefined,
  notes: undefined,
  bags: [],
  ...about,
});

test("what was written the most often comes first, once for each spelling", () => {
  expect(mostWritten(["Onyx", "Novel", " novel.", undefined, "", "Novel"])).toEqual(["Novel", "Onyx"]);
});

test("each flavor by itself, and no sentences", () => {
  const coffees = [
    coffee({ notes: "Cherry, dark chocolate; cocoa.", variety: ["Gesha"] }),
    coffee({ notes: "Bought it on our trip to the coast\ncocoa", variety: ["Caturra", "Gesha"] }),
  ];
  expect(knownWords(coffees, "notes")).toEqual(["cocoa", "Cherry", "dark chocolate"]);
  expect(knownWords(coffees, "variety")).toEqual(["Gesha", "Caturra"]);
  expect(knownWords(coffees, "country")).toEqual([]);
});
