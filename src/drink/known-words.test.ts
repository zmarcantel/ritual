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
  finished: undefined,
  look: undefined,
  ...about,
});

test("what was written the most often comes first, once for each spelling", () => {
  expect(mostWritten(["Onyx", "Novel", " novel.", undefined, "", "Novel"])).toEqual(["Novel", "Onyx"]);
});

test("each country by itself", () => {
  const coffees = [
    coffee({ country: "Guatemala, Costa Rica", variety: ["Gesha"] }),
    coffee({ country: "Costa Rica", variety: ["Caturra", "Gesha"] }),
  ];
  expect(knownWords(coffees, "country")).toEqual(["Costa Rica", "Guatemala"]);
  expect(knownWords(coffees, "variety")).toEqual(["Gesha", "Caturra"]);
  expect(knownWords(coffees, "processing")).toEqual([]);
});
