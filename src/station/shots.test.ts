import { flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import type { Readings, Recipe } from "./machine-messages.ts";
import type { MachineState } from "./machine-state.ts";
import type { ShotId } from "./history.ts";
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
  shots.onWeight(36, 28_600);
  read(READY, 29_000);
  expect(shots.latest).toMatchObject({ phase: "settling", seconds: 28, weight: 36 });
  expect(shots.latest?.samples).toHaveLength(2);
  shots.onWeight(36.2, 29_200);
  shots.onFollowing("finished");
  flush();
  expect(shots.latest).toMatchObject({ phase: "over", weight: 36.2 });
  // Somebody takes the cup away.
  shots.onWeight(-182, 39_000);
  read(READY, 40_000);
  shots.onFollowing("idle");
  flush();
  expect(shots.latest?.weight).toBe(36.2);
});

/** A shot that has just stopped at 33g, 28 seconds after it began. */
function stopAt33() {
  shots.onFollowing("pouring");
  read(POURING, 0);
  weight = 33;
  read(POURING, 28_000);
  read(ENDING, 28_200);
}
function weigh(...weights: readonly number[]) {
  weights.forEach((each, index) => shots.onWeight(each, 28_200 + index * 200));
  flush();
}

test("a cup that's taken off at once keeps what was in it", () => {
  stopAt33();
  weigh(34, 34.8, -182.4, -182.4);
  expect(shots.latest).toMatchObject({ phase: "settling", weight: 34.8 });
  // An empty one, for the next shot.
  weigh(0, 0.1);
  shots.onFollowing("finished");
  flush();
  expect(shots.latest).toMatchObject({ phase: "over", weight: 34.8 });
});

test("a hand on the cup isn't coffee", () => {
  stopAt33();
  weigh(34, 61, 20, -182.4);
  expect(shots.latest?.weight).toBe(34);
});

/** Ten readings a second, from `from` on, as long as `seconds`. */
function stay(weight: number, from: number, seconds: number) {
  for (let at = from; at <= from + seconds * 1_000; at += 100) shots.onWeight(weight, at);
  flush();
}

test("every drip counts until the cup is lifted, also once Decaid is done with the shot", () => {
  stopAt33();
  weigh(34, 35);
  shots.onFollowing("finished");
  recipe = { ...RECIPE, dose: 20 };
  stay(35.6, 31_000, 1);
  expect(shots.latest).toMatchObject({ phase: "over", weight: 35.6, recipe: RECIPE });
  expect(shots.isCupLifted).toBe(false);
  stay(-182, 33_000, 0);
  expect(shots.isCupLifted).toBe(true);
  // It's back, with something in it.
  stay(36.4, 34_000, 2);
  expect([shots.latest?.weight, shots.isCupLifted]).toEqual([35.6, true]);
});

test("a hand that's on the cup later isn't coffee either, and what drips after it is", () => {
  stopAt33();
  weigh(34, 35);
  shots.onFollowing("finished");
  stay(52, 31_000, 2);
  stay(29, 33_500, 2);
  // Only for a moment, on the way up.
  stay(34.5, 36_000, 0.3);
  stay(36.5, 36_400, 0.3);
  expect([shots.latest?.weight, shots.isCupLifted]).toEqual([35, false]);
  stay(35.4, 37_000, 1);
  expect(shots.latest?.weight).toBe(35.4);
});

test("the next shot's cup is there again", () => {
  stopAt33();
  shots.onFollowing("finished");
  stay(-182, 31_000, 0);
  expect(shots.isCupLifted).toBe(true);
  weight = 0;
  read(POURING, 60_000);
  expect(shots.isCupLifted).toBe(false);
});

test("a cup that's lifted while it pours keeps what was in it, until it's back", () => {
  read(POURING, 0);
  weight = 20;
  read(POURING, 15_000);
  weight = -182;
  read(POURING, 15_200);
  expect(shots.latest).toMatchObject({ weight: 20, samples: [{}, { weight: 20 }, { weight: undefined }] });
  weight = 21;
  read(POURING, 17_000);
  expect(shots.latest?.weight).toBe(21);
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

test("without a scale there's still a shot", () => {
  weight = undefined;
  read(POURING, 0);
  expect(shots.latest).toMatchObject({ weight: undefined, samples: [{ weight: undefined }] });
  read(READY, 1_000);
  expect(shots.latest?.phase).toBe("over");
});

test("when the machine is lost, nobody knows whether it still pours, and the scale goes on", () => {
  weight = 14;
  read(POURING, 0);
  shots.onGone();
  shots.onWeight(20, 3_000);
  flush();
  expect(shots.latest).toMatchObject({ phase: "unseen", weight: 20 });
  // Back in time to see the end.
  weight = 30;
  read(POURING, 8_000);
  expect(shots.latest).toMatchObject({ number: 1, phase: "pouring", seconds: 8, weight: 30 });
  shots.onGone();
  shots.onWeight(37, 12_000);
  read(READY, 20_000);
  expect(shots.latest).toMatchObject({ number: 1, phase: "over", weight: 37 });
});

test("one that pours long after that is another shot", () => {
  read(POURING, 0);
  shots.onGone();
  read(POURING, 600_000);
  expect(shots.latest).toMatchObject({ number: 2, seconds: 0 });
  expect(shots.previous?.phase).toBe("over");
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

test("Decaid can say which shot it is a moment after the first water", () => {
  read(POURING, 0);
  expect(shots.latest?.id).toBeUndefined();
  shots.onFollowing("pouring", "shot-7" as ShotId);
  flush();
  expect(shots.latest?.id).toBe("shot-7");
});
