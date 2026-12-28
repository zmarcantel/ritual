import { expect, test } from "vitest";
import { watchBeans, type Beans } from "./beans.ts";
import { createSteady } from "./weighing.ts";

/** Readings ten times a second: each weight, and for how many seconds. */
function play(...weights: readonly (readonly [weight: number, seconds: number])[]): Beans {
  const steady = createSteady();
  let at = 0;
  let now: Beans = "waiting";
  for (const [weight, seconds] of weights) {
    for (let tick = 0; tick < seconds * 10; tick++) now = watchBeans(now, steady(weight, (at += 100)), 18);
  }
  return now;
}
const CUP = -84;

test("the cup is lifted with about the dose in it", () => {
  expect(play([0, 2], [9, 0.3], [18.1, 2])).toBe("weighed");
  expect(play([0, 2], [18.1, 2], [CUP, 0.5])).toBe("weighed");
  expect(play([0, 2], [18.1, 2], [CUP, 1.5])).toBe("taken");
});

test("an empty cup, or one that isn't full enough, doesn't count", () => {
  expect(play([0, 2], [CUP, 3])).toBe("waiting");
  expect(play([0, 2], [9, 2], [CUP, 3])).toBe("waiting");
  // Beans that only passed by the dose.
  expect(play([0, 2], [18, 0.3], [30, 2], [CUP, 3])).toBe("waiting");
  // Tipped back into the bag, and then put away.
  expect(play([18, 2], [0, 2], [CUP, 3])).toBe("waiting");
});

test("taking a few beans out isn't lifting the cup", () => {
  expect(play([19, 2], [17.8, 3])).toBe("weighed");
  expect(play([18, 2], [CUP, 0.4], [17.9, 2])).toBe("weighed");
  // A scale that drifts.
  expect(play([18, 2], [-1, 3])).toBe("waiting");
});
