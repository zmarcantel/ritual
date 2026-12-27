import { expect, test } from "vitest";
import { partOf, stepped, valueAt, within } from "./range.ts";

const DOSE = { min: 5, max: 30, step: 0.1 };

test("a value is always one that's allowed", () => {
  expect(within(DOSE, 18.04)).toBe(18);
  expect(within(DOSE, 4)).toBe(5);
  expect(within(DOSE, 31)).toBe(30);
});

test("many small steps don't add up to a number that's slightly off", () => {
  let value = 18;
  for (let i = 0; i < 7; i++) value = stepped(DOSE, value, 1);
  expect(value).toBe(18.7);
});

test("steps stop at the ends", () => {
  expect(stepped(DOSE, 29.9, 10)).toBe(30);
  expect(stepped(DOSE, 5, -1)).toBe(5);
});

test("a part of the range and back", () => {
  const range = { min: 80, max: 98, step: 0.5 };
  expect(partOf(range, 89)).toBe(0.5);
  expect(valueAt(range, 0.5)).toBe(89);
  expect(partOf(range, 120)).toBe(1);
});
