import { expect, test } from "vitest";
import { FIRST_UNITS, readPreferences } from "./kitchen.ts";

test("whoever chose milliliters before there was a page for units still has them", () => {
  expect(readPreferences({ volumeUnit: "ml" }).units).toEqual({ ...FIRST_UNITS, drinkMilk: "ml", water: "ml" });
  expect(readPreferences({ volumeUnit: "oz" }).units).toEqual(FIRST_UNITS);
  expect(readPreferences({}).units).toEqual(FIRST_UNITS);
});

test("a unit that this Ritual doesn't have is as it is at first", () => {
  const units = { ...FIRST_UNITS, temperature: "°F", pressure: "atm" };
  expect(readPreferences({ units }).units).toEqual({ ...FIRST_UNITS, temperature: "°F" });
});

test("the milk in the drink stays in the unit it had before it had a choice of its own", () => {
  const before = (milk: string, water: string) => readPreferences({ units: { milk, water } }).units;
  expect(before("ml", "oz")).toMatchObject({ milk: "ml", drinkMilk: "ml", water: "oz" });
  expect(before("g", "ml")).toMatchObject({ milk: "g", drinkMilk: "ml", water: "ml" });
  expect(before("oz", "ml")).toMatchObject({ milk: "oz", drinkMilk: "oz", water: "ml" });
  expect(readPreferences({ units: { milk: "ml", drinkMilk: "oz" } }).units).toMatchObject({
    milk: "ml",
    drinkMilk: "oz",
  });
});
