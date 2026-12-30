import { describe, expect, test } from "vitest";
import { createOpenWater, createSloshing, HIGHEST, type Waves } from "./waves.ts";

const HEIGHT = 240;
const STEP = 1 / 120;
const ys = Array.from({ length: 25 }, (_, index) => index * 10);

function run(waves: Waves, seconds: number, pace: number): void {
  for (let step = 0; step < seconds / STEP; step++) waves.step(STEP, pace);
}

describe.for([
  ["open water", createOpenWater],
  ["sloshing", createSloshing],
] as const)("%s", ([, create]) => {
  test("is flat before anything is poured", () => {
    const waves = create(HEIGHT);
    expect(waves.isCalm).toBe(true);
    expect(Math.max(...ys.map((y) => Math.abs(waves.at(y))))).toBe(0);
  });

  test("moves while it fills, and never further than the limit", () => {
    const waves = create(HEIGHT);
    const reached: number[] = [];
    for (let part = 0; part < 100; part++) {
      run(waves, 0.1, 1);
      reached.push(...ys.map((y) => Math.abs(waves.at(y))));
    }
    expect(waves.isCalm).toBe(false);
    expect(Math.max(...reached)).toBeGreaterThan(4);
    expect(Math.max(...reached)).toBeLessThan(HIGHEST);
  });

  test("comes to rest, so that nothing has to be drawn anymore", () => {
    const waves = create(HEIGHT);
    run(waves, 5, 1);
    run(waves, 12, 0);
    expect(waves.isCalm).toBe(true);
  });

  test("is the same each time", () => {
    const [one, other] = [create(HEIGHT), create(HEIGHT)];
    run(one, 3, 0.8);
    run(other, 3, 0.8);
    expect(ys.map((y) => one.at(y))).toEqual(ys.map((y) => other.at(y)));
  });
});

test("open water never shows more or less milk than there is", () => {
  const waves = createOpenWater(HEIGHT);
  for (let part = 0; part < 50; part++) {
    run(waves, 0.1, 1);
    const middle = ys.reduce((sum, y) => sum + waves.at(y), 0) / ys.length;
    expect(Math.abs(middle)).toBeLessThan(1.5);
  }
});
