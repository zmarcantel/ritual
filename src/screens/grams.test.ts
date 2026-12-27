import { expect, test } from "vitest";
import { dateText, dayIn, gramsIn } from "./grams.ts";

test("an amount is read however it's typed", () => {
  expect(["250", " 250g ", "249,5", "18.04", "0"].map(gramsIn)).toEqual([250, 250, 249.5, 18, 0]);
  expect(gramsIn("  ")).toBeNull();
  expect(["a bag", "-3", "1.2.3", "99999"].map(gramsIn)).toEqual([undefined, undefined, undefined, undefined]);
});

test("a day stays that day, there and back", () => {
  expect(dayIn("2026-12-14")).toBe(new Date(2026, 11, 14, 12).getTime());
  expect(dateText(dayIn("2026-03-01")!)).toBe("2026-03-01");
  expect(dayIn("")).toBeNull();
});
