import { expect, test } from "vitest";
import { isFound, isSimilar, suggested, type Named } from "./similar.ts";

test.for([
  ["roaster", "Creature Coffee", "Creature Coffee Co", true],
  ["roaster", "Creature, Co.", "The Creature Roasters", true],
  ["roaster", "Freind Coffee", "Friend Coffee", true],
  ["roaster", "Onyx", "Onix", false],
  ["roaster", "Northside", "Southside", false],
  ["roaster", "The Coffee Company", "Coffee Roasters", false],
  ["coffee", "Friend Blend", "Friend Blend Espresso", true],
  ["coffee", "Yirgacheffe", "Yirgachefe", true],
  ["coffee", "Huila Washed", "Huila Natural", false],
  ["coffee", "Huila", "Huila Decaf", false],
  ["coffee", "Lot number 11", "Lot number 12", false],
  ["coffee", "Espresso", "Filter", false],
] as const satisfies readonly (readonly [Named, string, string, boolean])[])(
  "%s: %s and %s: %s",
  ([what, a, b, is]) => {
    expect(isSimilar(a, b, what)).toBe(is);
    expect(isSimilar(b, a, what)).toBe(is);
  },
);

test("roasters are suggested by the start of any word, or when it's similar, until it's there", () => {
  const all = ["Creature Coffee", "Northside", "Onyx", "Big Creek"];
  expect(suggested("cre", all, "roaster")).toEqual(["Creature Coffee", "Big Creek"]);
  expect(suggested("reat", all, "roaster")).toEqual([]);
  expect(suggested("Creature Coffee Co", all, "roaster")).toEqual(["Creature Coffee"]);
  expect(suggested("creature coffee.", all, "roaster")).toEqual([]);
  expect(suggested(" ", all, "roaster")).toEqual([]);
});

test("a list is searched for every word, without accents, and with a letter wrong", () => {
  const text = "Café Crème, by Damian";
  for (const typed of ["creme", "damian cafe", "Damain", "rème", ""]) expect(isFound(typed, text)).toBe(true);
  for (const typed of ["cafe latte", "xyz"]) expect(isFound(typed, text)).toBe(false);
});
