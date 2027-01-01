import { expect, test } from "vitest";
import { writtenLarge } from "./large.ts";
import { COUNTED_IN, createUnits, inVolume } from "./units.ts";

test("grams and milliliters become larger units, and ounces stay", () => {
  const units = createUnits(() => COUNTED_IN);
  const ounces = createUnits(() => ({ ...COUNTED_IN, weight: "oz", milk: "oz", drinkMilk: "oz", water: "oz" }));
  expect(writtenLarge(units, "heap", 940)).toBe("940g");
  // "1000g" would be the only number with four digits.
  expect(writtenLarge(units, "heap", 999.6)).toBe("1.0kg");
  expect(writtenLarge(units, "water", 4120)).toBe("4.1l");
  expect(writtenLarge(ounces, "heap", 4120)).toBe("145.3oz");
  expect(writtenLarge(ounces, inVolume({ density: 1 }), 1000)).toBe("33.8 fl oz");
});
