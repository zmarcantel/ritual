import { flush } from "solid-js";
import { beforeEach, expect, test, vi } from "vitest";
import { createGuard, FLAKY_AFTER_MS, LOST_AFTER_MS, type GuardWatch } from "./guard.ts";
import type { Readings } from "./machine-messages.ts";
import type { MachineState } from "./machine-state.ts";

const PREPARING = { type: "espresso", phase: "preparing" } as const;
const POURING = { type: "espresso", phase: "pouring" } as const;
const READY = { type: "ready" } as const;

const now = {
  isOn: true,
  isForDrinking: true,
  hasScale: true,
  dose: 20 as number | undefined,
  targetYield: 36 as number | undefined,
};
const stop = vi.fn<() => void>();
let guard: GuardWatch;
beforeEach(() => {
  Object.assign(now, { isOn: true, isForDrinking: true, hasScale: true, dose: 20, targetYield: 36 });
  stop.mockClear();
  guard = createGuard({
    shotAhead: () => 1,
    isOn: () => now.isOn,
    isForDrinking: () => now.isForDrinking,
    dose: () => now.dose,
    targetYield: () => now.targetYield,
    hasScale: () => now.hasScale,
    stop,
  });
  read(READY, 0);
});
function read(state: MachineState, at: number, flow = 2) {
  guard.onReadings({ state, flow } as Readings, at);
  flush();
}
/** A shot that pours, with 2 g/s from 1 s on, and a reading and a weight each tenth of a second. */
function pour(from: number, to: number, { hasWeight = true } = {}) {
  for (let at = from; at <= to; at += 100) {
    if (hasWeight) guard.onWeight(((at - 1_000) / 1_000) * 2, at);
    read(POURING, at);
  }
}
function begin() {
  read(PREPARING, 100);
  read(PREPARING, 200);
  guard.onFollowing("preheating");
}

test("a shot that Decaid follows is left alone", () => {
  begin();
  pour(1_000, 18_900);
  expect(stop).not.toHaveBeenCalled();
  expect(guard.stopped).toBeUndefined();
  expect(guard.isScaleFlaky).toBe(false);
});

test("one that Decaid would miss is stopped before the water flows, and again if that didn't help", () => {
  guard.onFollowing("stopping");
  flush();
  expect(guard.isLastShotSettling).toBe(true);
  read(PREPARING, 100);
  // What Decaid says about this shot may still be on its way.
  expect(stop).not.toHaveBeenCalled();
  read(PREPARING, 200);
  expect(guard.stopped).toBe("lastShotSettling");
  read(PREPARING, 1_100);
  expect(stop).toHaveBeenCalledTimes(1);
  read(PREPARING, 1_200);
  expect(stop).toHaveBeenCalledTimes(2);
  // The next one is another shot.
  read(READY, 1_300);
  guard.onFollowing("idle");
  read(PREPARING, 9_000);
  expect(guard.stopped).toBeUndefined();
});

test("one that Decaid doesn't follow for any other reason is stopped before its water, or after a moment", () => {
  read(PREPARING, 100);
  read(PREPARING, 1_000);
  expect(stop).not.toHaveBeenCalled();
  read(PREPARING, 1_100);
  expect(guard.stopped).toBe("lastShotSettling");
  read(READY, 1_200);
  read(PREPARING, 5_000);
  read(POURING, 5_200);
  expect(stop).toHaveBeenCalledTimes(2);
});

test("a shot without a scale is stopped, but not a cleaning, and not when it's switched off", () => {
  now.hasScale = false;
  now.isForDrinking = false;
  begin();
  expect(stop).not.toHaveBeenCalled();
  read(READY, 300);
  now.isForDrinking = true;
  now.isOn = false;
  begin();
  expect(stop).not.toHaveBeenCalled();
  read(READY, 300);
  now.isOn = true;
  begin();
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBe("noScale");
});

test("a shot that was running when Ritual opened isn't stopped for how it began", () => {
  guard.onGone();
  now.hasScale = false;
  read(PREPARING, 100);
  read(PREPARING, 200);
  expect(stop).not.toHaveBeenCalled();
});

test("when the scale goes silent, there's a warning first, and then it stops", () => {
  begin();
  pour(1_000, 5_000);
  pour(5_100, 5_000 + FLAKY_AFTER_MS, { hasWeight: false });
  expect(guard.isScaleFlaky).toBe(false);
  pour(5_100 + FLAKY_AFTER_MS, 4_900 + LOST_AFTER_MS, { hasWeight: false });
  expect(guard.isScaleFlaky).toBe(true);
  expect(stop).not.toHaveBeenCalled();
  read(POURING, 5_000 + LOST_AFTER_MS);
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBe("scaleLost");
});

test("before the first water, a silent scale has nothing to say", () => {
  begin();
  read(PREPARING, 60_000);
  read(POURING, 60_100);
  read(POURING, 60_000 + LOST_AFTER_MS);
  expect(stop).not.toHaveBeenCalled();
});

test("while it's silent, the weight is worked out from the flow, and it stops at the target", () => {
  begin();
  // 33 g in the cup, and 2 more on their way.
  pour(1_000, 17_500);
  expect(stop).not.toHaveBeenCalled();
  pour(17_600, 18_100, { hasWeight: false });
  expect(stop).toHaveBeenCalledOnce();
  // It isn't a problem: it stopped where it should.
  expect(guard.stopped).toBeUndefined();
});

test("once Decaid has lost the scale, Ritual stops it at the target", () => {
  begin();
  pour(1_000, 5_000);
  guard.onScaleGone();
  pour(6_000, 17_900);
  expect(stop).not.toHaveBeenCalled();
  pour(18_000, 18_000);
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBeUndefined();
});

test("if Decaid doesn't stop it at the target, Ritual does", () => {
  begin();
  pour(1_000, 19_000);
  expect(stop).toHaveBeenCalledOnce();
});

test("a cup that was never tared isn't coffee", () => {
  begin();
  for (let at = 1_000; at < 5_000; at += 100) {
    guard.onWeight(214, at);
    read(POURING, at);
  }
  expect(stop).not.toHaveBeenCalled();
});

test("without a target there's nothing to stop at, but the scale is still needed", () => {
  now.targetYield = undefined;
  begin();
  pour(1_000, 30_000);
  expect(stop).not.toHaveBeenCalled();
  pour(30_100, 32_000, { hasWeight: false });
  expect(guard.stopped).toBe("scaleLost");
});

/** Water at 2ml/s, while the scale says the same all the time. */
function pourPast(weight: number, from: number, to: number) {
  for (let at = from; at <= to; at += 100) {
    guard.onWeight(weight, at);
    read(POURING, at);
  }
}

test("when nothing lands on the scale, it's stopped at once", () => {
  begin();
  pourPast(0.2, 1_000, 33_000);
  expect(stop).not.toHaveBeenCalled();
  pourPast(0.2, 33_100, 34_500);
  expect(stop).toHaveBeenCalled();
  expect(guard.cup).toBe("missing");
  expect(guard.stopped).toBe("nothingLanded");
});

test("or it goes by the water, for a cup beside the scale, and stops at about the yield", () => {
  guard.whenNothingLands("goByWater");
  begin();
  // 64ml. In a real shot with 20g, there can be nothing until 62.
  pourPast(0.2, 1_000, 33_000);
  expect(guard.cup).toBe("onScale");
  pourPast(0.2, 33_100, 39_500);
  expect(guard.cup).toBe("missing");
  expect(stop).not.toHaveBeenCalled();
  // 44ml stays behind, and 2 more are on their way.
  pourPast(0.2, 39_600, 40_100);
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBe("byWater");
  // It's still true after the shot, and not in the next one.
  read(READY, 41_000);
  expect(guard.cup).toBe("missing");
  read(PREPARING, 60_000);
  expect(guard.cup).toBe("onScale");
});

test.each([
  { dose: 14, targetYield: 28, landsWithin: 46, stopsAt: 57 },
  { dose: 26, targetYield: 52, landsWithin: 86, stopsAt: 107 },
])("$dose g of coffee takes in its own amount of water first", ({ dose, targetYield, landsWithin, stopsAt }) => {
  guard.whenNothingLands("goByWater");
  Object.assign(now, { dose, targetYield });
  const timeOf = (water: number) => 1_000 + water * 500;
  begin();
  pourPast(0.2, 1_000, timeOf(landsWithin - 1));
  expect(guard.cup).toBe("onScale");
  pourPast(0.2, timeOf(landsWithin - 1) + 100, timeOf(landsWithin + 1));
  expect(guard.cup).toBe("missing");
  pourPast(0.2, timeOf(landsWithin + 1) + 100, timeOf(stopsAt - 1));
  expect(stop).not.toHaveBeenCalled();
  pourPast(0.2, timeOf(stopsAt - 1) + 100, timeOf(stopsAt + 1));
  expect(stop).toHaveBeenCalled();
});

test("when the cup is lifted, it goes on from its last weight by the water", () => {
  begin();
  pour(1_000, 11_000);
  pourPast(-162, 11_100, 13_000);
  expect(guard.cup).toBe("lifted");
  expect(guard.isScaleFlaky).toBe(false);
  expect(stop).not.toHaveBeenCalled();
  pourPast(-162, 13_100, 18_100);
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBe("byWater");
});

test("a cup that's put back is weighed again", () => {
  begin();
  pour(1_000, 11_000);
  pourPast(-162, 11_100, 13_000);
  pour(13_100, 18_900);
  expect(guard.cup).toBe("onScale");
  expect(stop).not.toHaveBeenCalled();
  pour(19_000, 19_000);
  expect(stop).toHaveBeenCalledOnce();
  expect(guard.stopped).toBeUndefined();
});

test("a lost scale can be allowed, and then a scale that's there still stops a shot", () => {
  now.isOn = false;
  begin();
  pourPast(0, 1_000, 35_000);
  expect(guard.stopped).toBe("nothingLanded");
  read(READY, 36_000);
  stop.mockClear();
  read(PREPARING, 60_000);
  for (let at = 60_100; at < 90_000; at += 100) read(POURING, at);
  expect(stop).not.toHaveBeenCalled();
});

test("when Decaid loses the machine and finds it again, Ritual stops the shot at its target", () => {
  begin();
  pour(1_000, 5_000);
  guard.onGone();
  for (let at = 5_100; at < 9_000; at += 100) guard.onWeight(((at - 1_000) / 1_000) * 2, at);
  pour(9_000, 17_900);
  expect(stop).not.toHaveBeenCalled();
  pour(18_000, 18_000);
  expect(stop).toHaveBeenCalledOnce();
});

test("a weight that catches up in a jump isn't taken for the flow", () => {
  begin();
  // Decaid was busy for a moment, twice, as on a slow tablet. After the first time, the scale's weight came all at once.
  for (const at of [1_000, 1_200, 1_400]) {
    guard.onWeight(0, at);
    read(POURING, at, 8);
  }
  for (const [at, weight] of [
    [2_450, 1.5],
    [2_700, 7.2],
  ] as const) {
    guard.onWeight(weight, at);
    read(POURING, at, 8);
  }
  read(POURING, 3_360, 8);
  expect(stop).not.toHaveBeenCalled();
});

test("a shot that ran already when Ritual was opened isn't stopped as a mistake", () => {
  // Nothing has been seen at rest since then.
  guard.onGone();
  guard.stopsMistakes(() => true);
  read(POURING, 100);
  read(POURING, 200);
  expect(guard.isStoppingMistake).toBe(false);
  expect(stop).not.toHaveBeenCalled();
});

test("water that nobody measured isn't counted, so a gap in the readings doesn't make the cup missing", () => {
  begin();
  for (let at = 1_000; at <= 3_000; at += 100) {
    guard.onWeight(0.2, at);
    read(POURING, at);
  }
  guard.onWeight(0.2, 40_000);
  read(POURING, 40_000);
  expect(guard.cup).toBe("onScale");
  expect(stop).not.toHaveBeenCalled();
});
