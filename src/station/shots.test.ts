import { flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import type { Readings, Recipe } from "./machine-messages.ts";
import type { MachineState } from "./machine-state.ts";
import { createShots } from "./shots.ts";

const BEFORE = { type: "espresso", phase: "preparing" } as const;
const POURING = { type: "espresso", phase: "pouring" } as const;
const ENDING = { type: "espresso", phase: "ending" } as const;
const READY = { type: "ready" } as const;

const RECIPE: Recipe = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 };
let weight: number | undefined;
let isForDrinking = true;
let recipe: Recipe;
let shots: ReturnType<typeof createShots>;
beforeEach(() => {
  weight = 0;
  isForDrinking = true;
  recipe = RECIPE;
  shots = createShots({ weight: () => weight, recipe: () => recipe, isForDrinking: () => isForDrinking });
});
function read(state: MachineState, at: number, pressure = 9) {
  shots.onReadings({ state, pressure, flow: 2 } as Readings, at);
  flush();
}

test("a shot begins with its first water, and is timed by the machine's own clock", () => {
  read(BEFORE, 1_000);
  expect(shots.latest).toBeUndefined();
  read({ type: "espresso", phase: "preinfusion" }, 5_000, 2);
  weight = 3;
  read(POURING, 5_250);
  expect(shots.latest).toEqual({
    number: 1,
    phase: "pouring",
    seconds: 0.25,
    weight: 3,
    recipe: RECIPE,
    targetYield: 36,
    samples: [
      { seconds: 0, pressure: 2, flow: 2, weight: 0 },
      { seconds: 0.25, pressure: 9, flow: 2, weight: 3 },
    ],
  });
});

test("the last drops count, for as long as Decaid waits for them, but not in the time", () => {
  shots.onFollowing("pouring");
  read(POURING, 0);
  weight = 34;
  read(POURING, 28_000);
  read(ENDING, 28_250);
  weight = 36;
  read(READY, 29_000);
  expect(shots.latest).toMatchObject({ phase: "settling", seconds: 28, weight: 36 });
  expect(shots.latest?.samples).toHaveLength(2);
  weight = 36.2;
  shots.onFollowing("finished");
  flush();
  expect(shots.latest).toMatchObject({ phase: "over", weight: 36.2 });
  // Somebody takes the cup away.
  weight = 0;
  isForDrinking = true;
  read(READY, 40_000);
  shots.onFollowing("idle");
  flush();
  expect(shots.latest?.weight).toBe(36.2);
});

test("a shot that Decaid isn't following is over as soon as the water stops", () => {
  shots.onFollowing("idle");
  read(POURING, 0);
  read(READY, 500);
  expect(shots.latest?.phase).toBe("over");
});

test("the next shot starts from nothing, and the one before is kept", () => {
  shots.onFollowing("pouring");
  read(POURING, 0);
  read(ENDING, 500);
  // Before the last one has settled.
  read(POURING, 1_000, 5);
  expect(shots.previous).toMatchObject({ phase: "over", samples: [{ pressure: 9 }] });
  expect(shots.latest).toMatchObject({ phase: "pouring", seconds: 0, samples: [{ pressure: 5 }] });
});

test("steam and hot water aren't shots", () => {
  read({ type: "steam", phase: "pouring" }, 0);
  read({ type: "hotWater", phase: "pouring" }, 0);
  expect(shots.latest).toBeUndefined();
});

test("without a scale there's still a shot, and when the machine is gone, it's over", () => {
  weight = undefined;
  read(POURING, 0);
  expect(shots.latest).toMatchObject({ weight: undefined, samples: [{ weight: undefined }] });
  shots.onGone();
  flush();
  expect(shots.latest?.phase).toBe("over");
});

test("a cleaning isn't a shot", () => {
  isForDrinking = false;
  read(POURING, 1_000);
  read(READY, 2_000);
  expect(shots.latest).toBeUndefined();
});

test("a grind that Decaid hears of late still counts, but a yield that came too late for the machine doesn't", () => {
  shots.onFollowing("pouring");
  read(POURING, 0);
  recipe = { dose: 18.2, targetYield: 40, grind: "2.3", temperature: 90 };
  read(POURING, 250);
  expect(shots.latest?.recipe).toEqual({ ...RECIPE, dose: 18.2, grind: "2.3" });
  read(ENDING, 500);
  // Decaid makes its own copy when the shot is over, so what comes until then is in both.
  recipe = { ...recipe, grind: "2.2" };
  shots.onFollowing("finished");
  flush();
  expect(shots.latest).toMatchObject({ phase: "over", recipe: { grind: "2.2" } });
  recipe = { ...recipe, grind: "2.1" };
  read(READY, 5_000);
  expect(shots.latest?.recipe?.grind).toBe("2.2");
});
