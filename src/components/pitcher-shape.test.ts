import { expect, test } from "vitest";
import { layersOf, MILK_HEIGHT, spread } from "./pitcher-shape.ts";

const FLAT_WHITE = { steamed: 160, inDrink: 130, growsTo: 1.25 };
const names = (...[portions, isSteamed]: Parameters<typeof layersOf>) =>
  layersOf(portions, isSteamed).map(({ name }) => name);

test("foam, milk and what's left over, and no foam of its own once it's steamed", () => {
  expect(names(FLAT_WHITE, false)).toEqual(["foam", "milk", "leftover"]);
  expect(names(FLAT_WHITE, true)).toEqual(["milk", "leftover"]);
  expect(names({ steamed: 180, inDrink: 180, growsTo: 1.33 }, false)).toEqual(["foam", "milk"]);
  // A few grams are only how somebody pours.
  expect(names({ steamed: 183, inDrink: 180, growsTo: 1.33 }, true)).toEqual(["milk"]);
});

test("the leftover is as large before as after, and its part of all of it", () => {
  const leftover = (isSteamed: boolean) => layersOf(FLAT_WHITE, isSteamed).at(-1);
  expect(leftover(false)).toEqual(leftover(true));
  expect(leftover(true)?.to).toBeCloseTo((30 / 160) * MILK_HEIGHT * 1.25);
});

test("the layers follow each other without a gap, whatever is steamed", () => {
  for (const steamed of [50, 130, 160, 300]) {
    const layers = layersOf({ steamed, inDrink: Math.min(steamed, 50), growsTo: 1.5 }, false);
    expect(layers.at(-1)?.from).toBe(0);
    layers.slice(1).forEach((layer, below) => expect(layer.to).toBe(layers[below]?.from));
  }
});

test("labels move up when they'd be too close, or too low", () => {
  expect(spread([10, 60, 110], 28, 200)).toEqual([10, 60, 110]);
  expect(spread([90, 100, 110], 28, 105)).toEqual([49, 77, 105]);
});
