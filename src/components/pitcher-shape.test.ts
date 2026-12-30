import { expect, test } from "vitest";
import { INSIDE, layersOf, leftAt, rightAt, spread, type Layer } from "./pitcher-shape.ts";

const FLAT_WHITE = { steamed: 160, inDrink: 130, density: 1.03, growsTo: 1.25 };
const names = (...portions: Parameters<typeof layersOf>) => layersOf(...portions).map(({ name }) => name);
const height = (layer: Layer | undefined) => (layer ? layer.bottom - layer.top : 0);

test("what stays in, the milk and the foam, from the bottom up", () => {
  expect(names(FLAT_WHITE)).toEqual(["staysIn", "milk", "foam"]);
  expect(names({ ...FLAT_WHITE, inDrink: 160 })).toEqual(["milk", "foam"]);
  // A few grams are only how somebody pours.
  expect(names({ ...FLAT_WHITE, steamed: 183, inDrink: 180 })).toEqual(["milk", "foam"]);
});

test("a drink with twice the foam has about twice as much of it in the picture", () => {
  const foam = (growsTo: number) => height(layersOf({ ...FLAT_WHITE, growsTo }).at(-1));
  expect(foam(1.5) / foam(1.25)).toBeGreaterThan(1.9);
  expect(foam(1.5) / foam(1.25)).toBeLessThan(2.1);
});

test("it never runs over, and has no two parts on top of each other", () => {
  for (const steamed of [50, 130, 160, 300]) {
    const layers = layersOf({ ...FLAT_WHITE, steamed, inDrink: Math.min(steamed, 100), growsTo: 1.5 });
    expect(layers[0]?.bottom).toBe(INSIDE.bottom);
    expect(layers.at(-1)?.top).toBeGreaterThan(INSIDE.top);
    layers.slice(1).forEach((layer, below) => expect(layer.bottom).toBeLessThan(layers[below]!.top));
  }
});

test("the sides lean in", () => {
  expect([leftAt(INSIDE.bottom), leftAt(INSIDE.top)]).toEqual([6, 13]);
  expect([rightAt(INSIDE.bottom), rightAt(INSIDE.top)]).toEqual([140, 136]);
});

test("labels move up when they'd be too close, or too low", () => {
  expect(spread([10, 60, 110], 28, 200)).toEqual([10, 60, 110]);
  expect(spread([90, 100, 110], 28, 105)).toEqual([49, 77, 105]);
});
