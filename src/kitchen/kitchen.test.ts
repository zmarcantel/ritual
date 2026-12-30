import { expect, test } from "vitest";
import { FIRST_UNITS, readPreferences } from "./kitchen.ts";

test("whoever chose milliliters before there was a page for units still has them", () => {
  expect(readPreferences({ volumeUnit: "ml" }).units).toEqual({ ...FIRST_UNITS, water: "ml" });
  expect(readPreferences({ volumeUnit: "oz" }).units).toEqual(FIRST_UNITS);
  expect(readPreferences({}).units).toEqual(FIRST_UNITS);
});

test("a unit that this Ritual doesn't have is as it is at first", () => {
  const units = { ...FIRST_UNITS, temperature: "°F", pressure: "atm" };
  expect(readPreferences({ units }).units).toEqual({ ...FIRST_UNITS, temperature: "°F" });
});
