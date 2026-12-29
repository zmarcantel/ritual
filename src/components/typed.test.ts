import { expect, test } from "vitest";
import { nearest, WAYS } from "./typed.ts";

test("numbers can have a comma, and a minus as Ritual writes it", () => {
  expect(["18.5", "18,5", "−5", "18g", "", "x"].map(WAYS.number.read)).toEqual([
    18.5,
    18.5,
    -5,
    18,
    undefined,
    undefined,
  ]);
});

test("minutes can be typed without a colon", () => {
  expect(WAYS.minutes.text(150)).toBe("2:30");
  expect(["2:30", "2.30", "2.5", "3", "x"].map(WAYS.minutes.read)).toEqual([150, 150, 150, 180, undefined]);
});

test("a time of day is as the browser has it", () => {
  expect(WAYS.timeOfDay.text(390)).toBe("06:30");
  expect(["06:30", ""].map(WAYS.timeOfDay.read)).toEqual([390, undefined]);
});

test("what's typed is the nearest allowed, and needn't be a large step", () => {
  expect([132, 9, 1_000].map((value) => nearest({ min: 10, max: 300, step: 5 }, value))).toEqual([132, 10, 300]);
  expect(nearest({ min: 0.4, max: 2, step: 0.1 }, 0.84)).toBe(0.8);
});
