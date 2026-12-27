import { expect, test } from "vitest";
import { arc, partToward, pointAt } from "./ring-shape.ts";

test("the middle of the arc is at the top, and its ends are level", () => {
  expect(pointAt(200, 0.5)).toEqual({ x: 100, y: 10 });
  expect(pointAt(200, 0).y).toBeCloseTo(pointAt(200, 1).y);
});

test.for([0, 0.2, 0.5, 0.93, 1])("the direction of a point on the ring is where it is: %d", (part) => {
  const { x, y } = pointAt(200, part);
  expect(partToward({ x: x - 100, y: y - 100 })).toBeCloseTo(part);
});

test("in the opening, it's the nearer end", () => {
  expect(partToward({ x: -10, y: 100 })).toBe(0);
  expect(partToward({ x: 10, y: 100 })).toBe(1);
});

test("more than half a circle goes the long way around", () => {
  expect(arc(200, 0, 1)).toContain(" 0 1 1 ");
  expect(arc(200, 0, 0.3)).toContain(" 0 0 1 ");
});
