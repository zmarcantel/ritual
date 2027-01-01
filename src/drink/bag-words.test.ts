import { expect, test } from "vitest";
import { LOOKS } from "../../test/bag-looks.ts";
import { readLook } from "../station/bag-look.ts";
import { wordsOn } from "./bag-words.ts";

test.for([
  // An AI misread it, and "Coffee Co" isn't in large letters on a bag.
  ["sideways", "Lantern Coffee Co", "Las Flores", "LANTERN", "LAS FLORES"],
  ["sticker", "Harbor & Co", "Kieni AA", "HARBOR", "KIENI AA"],
  ["serif", "Northside", "Huila", "NORTHSIDE", "huila"],
  ["overlapping", "The Old Mill Roasters", "Tarrazu", "Old Mill", "Tarrazu"],
  // A line of the roaster's coffees isn't the roaster.
  ["script", "Northside", "Decaf", "Nightfall", "DECAF"],
] as const)("%s from %s", ([look, roaster, name, brand, written]) => {
  expect(wordsOn(readLook(LOOKS[look])!, { roaster, name })).toEqual({ brand, name: written });
});

test("a roaster's name that's shorter on the bag stays like that", () => {
  const look = readLook({ ...LOOKS.sticker, brand: { ...LOOKS.sticker.brand, text: "ONYX" } })!;
  expect(wordsOn(look, { roaster: "Onyx Coffee Lab", name: "Kieni" }).brand).toBe("ONYX");
});

test("a short name that was misread is the roaster's too", () => {
  const look = readLook({ ...LOOKS.sticker, brand: { ...LOOKS.sticker.brand, text: "PERS" } })!;
  expect(wordsOn(look, { roaster: "Perk Coffee", name: "Kieni" }).brand).toBe("PERK");
  expect(wordsOn(look, { roaster: "Coffee", name: "Kieni" }).brand).toBe("PERS");
});
