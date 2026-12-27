import { flush } from "solid-js";
import { beforeEach, expect, test, vi } from "vitest";
import { createGuard, FLAKY_AFTER_MS, LOST_AFTER_MS, type GuardWatch } from "./guard.ts";
import type { Readings } from "./machine-messages.ts";
import type { MachineState } from "./machine-state.ts";

const PREPARING = { type: "espresso", phase: "preparing" } as const;
const POURING = { type: "espresso", phase: "pouring" } as const;
const READY = { type: "ready" } as const;

const now = { isOn: true, isForDrinking: true, hasScale: true, targetYield: 36 as number | undefined };
const stop = vi.fn<() => void>();
let guard: GuardWatch;
beforeEach(() => {
  Object.assign(now, { isOn: true, isForDrinking: true, hasScale: true, targetYield: 36 });
  stop.mockClear();
  guard = createGuard({
    isOn: () => now.isOn,
    isForDrinking: () => now.isForDrinking,
    targetYield: () => now.targetYield,
    hasScale: () => now.hasScale,
    stop,
  });
  read(READY, 0);
});
function read(state: MachineState, at: number) {
  guard.onReadings({ state } as Readings, at);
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
