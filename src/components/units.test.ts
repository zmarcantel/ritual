import { expect, test } from "vitest";
import type { Range } from "./range.ts";
import { byLines, COUNTED_IN, createUnits, inVolume, UNIT_CHOICES, type Kind, type UnitChoices } from "./units.ts";

const WHOLE = { density: 1.03 };
const metric = createUnits(() => COUNTED_IN);
const other = createUnits(() => ({
  weight: "oz",
  milk: "oz",
  drinkMilk: "oz",
  water: "oz",
  temperature: "°F",
  pressure: "psi",
  tank: "in",
}));

test("everything has its unit, and no decimal that says nothing", () => {
  expect(metric.written("weight", 18)).toBe("18g");
  expect(metric.written("weight", 18.1)).toBe("18.1g");
  expect(metric.written("temperature", 93)).toBe("93°");
  expect(metric.written("temperature", 92.5)).toBe("92.5°");
  expect(metric.written("none", 2.4)).toBe("2.4");
  expect(metric.written(WHOLE, 150)).toBe("150g");
  expect(metric.writtenLive("weight", -312)).toBe("−312.0g");
});

test("the same in the other units", () => {
  expect(other.written("weight", 18)).toBe("0.63oz");
  expect(other.writtenLive("weight", 36)).toBe("1.27oz");
  expect(other.written("water", 190)).toBe("6.4oz");
  expect(other.written(WHOLE, 150)).toBe("4.9 fl oz");
  expect(other.written("temperature", 93)).toBe("199°");
  expect(other.written("pressure", 9)).toBe("131psi");
  expect(other.written("tank", 25)).toBe("0.98in");
});

test("milk can be in milliliters, which aren't grams", () => {
  const units = createUnits(() => ({ ...COUNTED_IN, milk: "ml" }));
  expect(units.written(WHOLE, 206)).toBe("200ml");
  expect(units.written("weight", 206)).toBe("206g");
});

test("milk is weighed in the pitcher, and has a volume in the drink", () => {
  const units = createUnits(() => ({ ...COUNTED_IN, drinkMilk: "oz" }));
  expect([WHOLE, inVolume(WHOLE), byLines(WHOLE)].map((kind) => units.written(kind, 180))).toEqual([
    "180g",
    "5.9 fl oz",
    "5.9 fl oz",
  ]);
  const lines = createUnits(() => ({ ...COUNTED_IN, milk: "ml", drinkMilk: "oz" }));
  expect([WHOLE, inVolume(WHOLE), byLines(WHOLE)].map((kind) => lines.written(kind, 180))).toEqual([
    "175ml",
    "5.9 fl oz",
    "175ml",
  ]);
});

test("five degrees warmer is nine in Fahrenheit, and not 41", () => {
  expect(other.written("warmer", 5)).toBe("9°");
  expect(metric.written("warmer", 5)).toBe("5°");
});

test("a temperature that's going up only shows what it has reached", () => {
  expect(metric.writtenReached(92.9)).toBe("92°");
  expect(metric.writtenReached(93)).toBe("93°");
  // Just below 93, so not the 199° that 93 is shown as.
  expect(other.writtenReached(92.7)).toBe("198°");
  expect(other.writtenReached(93)).toBe("199°");
});

test("what can be set has round steps and ends, and never leaves its limits", () => {
  const temperatures: Range = { min: 80, max: 98, step: 0.5 };
  expect(metric.range("temperature", temperatures)).toBe(temperatures);
  expect(other.range("temperature", temperatures)).toEqual({ min: 176, max: 208, step: 1 });
  expect(other.range("water", { min: 60, max: 700, step: 10 })).toEqual({ min: 2.5, max: 23.5, step: 0.5 });
  expect(other.range("weight", { min: 7, max: 25, step: 0.1 })).toEqual({ min: 0.25, max: 0.88, step: 0.01 });
  expect(other.range("warmer", { min: -10, max: 10, step: 0.5 })).toEqual({ min: -18, max: 18, step: 1 });
});

test("what's set becomes the roundest number that looks the same", () => {
  expect(other.counted("temperature", 199)).toBe(93);
  expect(other.counted("temperature", 200)).toBe(93.5);
  expect(other.counted("weight", 0.63)).toBe(18);
  expect(metric.counted("weight", 18.04)).toBe(18.04);
});

/** Without the pressure, which nobody sets. */
const KINDS: readonly Kind[] = ["weight", "heap", "water", "temperature", "warmer", "tank", WHOLE];
const ALL: readonly UnitChoices[] = [0, 1, 2].map((index) => {
  const nth = <Value>(choices: readonly Value[]) => choices[Math.min(index, choices.length - 1)]!;
  return {
    weight: nth(UNIT_CHOICES.weight),
    milk: nth(UNIT_CHOICES.milk),
    drinkMilk: nth(UNIT_CHOICES.drinkMilk),
    water: nth(UNIT_CHOICES.water),
    temperature: nth(UNIT_CHOICES.temperature),
    pressure: nth(UNIT_CHOICES.pressure),
    tank: nth(UNIT_CHOICES.tank),
  };
});

test("whatever is set is shown as it was set", () => {
  for (const choices of ALL) {
    const units = createUnits(() => choices);
    for (const kind of KINDS) {
      const range = units.range(kind, { min: 1, max: 60, step: 1 });
      for (let shown = range.min; shown <= range.max; shown += range.step) {
        const looks = units.number(kind, units.counted(kind, shown));
        expect(Math.abs(Number(looks) - shown)).toBeLessThan(0.006);
      }
    }
  }
});
