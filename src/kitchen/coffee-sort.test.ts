import { expect, test } from "vitest";
import { readCoffeeOrder, USUAL_ORDER } from "./coffee-sort.ts";

test("the order that somebody chose is still there the next time, and anything else is the usual one", () => {
  expect(readCoffeeOrder({ sort: "leastLeft" }, USUAL_ORDER)).toEqual({ sort: "leastLeft" });
  expect(readCoffeeOrder({ sort: "no such order" }, USUAL_ORDER)).toEqual(USUAL_ORDER);
  expect(readCoffeeOrder({}, USUAL_ORDER)).toEqual(USUAL_ORDER);
});
