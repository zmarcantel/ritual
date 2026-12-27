import { expect, test } from "vitest";
import { grindOf } from "./grind-of.ts";

test.for([
  ["29.00", "29"],
  ["29.0", "29"],
  ["2.40", "2.4"],
  ["2,4", "2.4"],
  ["10", "10"],
  ["0.0", "0"],
  // It would be another setting.
  ["29.25", "29.25"],
  // Neither a number nor ours to change.
  ["3 turns 10.0", "3 turns 10.0"],
  ["1.10.0", "1.10.0"],
  [" 8 ", "8"],
  ["", undefined],
  [undefined, undefined],
] as const)("%s is written %s", ([from, to]) => {
  expect(grindOf(from)).toBe(to);
});
