import { expect, test } from "vitest";
import { wheelsFor, type WheelPart } from "./wheel-parts.ts";

const shown = (wheels: readonly WheelPart[], value: number) => wheels.map(({ items, of }) => items[of(value)]);
/** Every wheel at every place, and back. */
function turnAll(wheels: readonly WheelPart[], value: number): void {
  for (const { items, of, to } of wheels) for (const index of items.keys()) expect(of(to(value, index))).toBe(index);
}

test("seconds go from the least to the most", () => {
  const wheels = wheelsFor("seconds", { min: 5, max: 90 }, true);
  expect(shown(wheels, 25)).toEqual(["25"]);
  expect([wheels[0]!.items[0], wheels[0]!.items.at(-1)]).toEqual(["5", "90"]);
  turnAll(wheels, 25);
});

test("a duration is minutes and seconds", () => {
  const wheels = wheelsFor("duration", { min: 0, max: 900 }, true);
  expect(shown(wheels, 150)).toEqual(["2", "30"]);
  expect(wheels[0]!.items.at(-1)).toBe("15");
  // It was typed once. Turning the minutes doesn't change the rest.
  expect(shown(wheels, 152)).toEqual(["2", "30"]);
  expect(wheels[0]!.to(152, 4)).toBe(272);
  turnAll(wheels, 150);
});

test("a time of day has AM and PM only where people use them", () => {
  const day = { min: 0, max: 1_435 };
  const with12 = wheelsFor("timeOfDay", day, true);
  expect([0, 390, 720, 1_320].map((at) => shown(with12, at))).toEqual([
    ["12", "00", "AM"],
    ["6", "30", "AM"],
    ["12", "00", "PM"],
    ["10", "00", "PM"],
  ]);
  expect(with12[2]!.to(390, 1)).toBe(390 + 720);
  turnAll(with12, 390);
  turnAll(with12, 1_320);
  const with24 = wheelsFor("timeOfDay", day, false);
  expect(shown(with24, 1_320)).toEqual(["22", "00"]);
  turnAll(with24, 1_320);
});
