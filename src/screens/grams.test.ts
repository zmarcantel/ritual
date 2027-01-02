import { expect, test } from "vitest";
import { dateText, dayIn, gramsIn } from "./grams.ts";

test("an amount is read however it's typed", () => {
  expect(["250", " 250g ", "249,5", "18.04", "0"].map((text) => gramsIn(text, "g"))).toEqual([250, 250, 249.5, 18, 0]);
  expect(gramsIn("  ", "g")).toBeNull();
  expect(["a bag", "-3", "1.2.3", "99999"].map((text) => gramsIn(text, "g"))).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

test("where weights are in ounces, a bag is too", () => {
  expect(["12", "12oz"].map((text) => gramsIn(text, "oz"))).toEqual([340.2, 340.2]);
});

test("a unit that's typed counts, whichever one somebody chose", () => {
  expect(["12oz", "12 OZ", "250g"].map((text) => gramsIn(text, "g"))).toEqual([340.2, 340.2, 250]);
  expect(["250g", "250 G"].map((text) => gramsIn(text, "oz"))).toEqual([250, 250]);
  expect(["2lb", "g", "12 oz g"].map((text) => gramsIn(text, "g"))).toEqual([undefined, undefined, undefined]);
});

test("a day stays that day, there and back", () => {
  expect(dayIn("2026-12-14")).toBe(new Date(2026, 11, 14, 12).getTime());
  expect(dateText(dayIn("2026-03-01")!)).toBe("2026-03-01");
  expect(dayIn("")).toBeNull();
});
