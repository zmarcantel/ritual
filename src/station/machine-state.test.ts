import { expect, test } from "vitest";
import { isMaking, toState, type MachineState } from "./machine-state.ts";

test.for<[string, string, MachineState, boolean]>([
  ["idle", "idle", { type: "ready" }, false],
  ["idle", "preparingForShot", { type: "heating" }, false],
  ["schedIdle", "idle", { type: "ready" }, false],
  ["schedIdle", "preparingForShot", { type: "heating" }, false],
  ["heating", "idle", { type: "heating" }, false],
  ["preheating", "idle", { type: "heating" }, false],
  ["sleeping", "idle", { type: "sleeping" }, false],
  ["needsWater", "refillStopped", { type: "needsWater" }, false],
  ["espresso", "preparingForShot", { type: "espresso", phase: "preparing" }, true],
  ["espresso", "preinfusion", { type: "espresso", phase: "preinfusion" }, true],
  ["espresso", "pouring", { type: "espresso", phase: "pouring" }, true],
  ["espresso", "pouringDone", { type: "espresso", phase: "ending" }, false],
  ["steam", "pausedSteam", { type: "steam", phase: "paused" }, true],
  ["steam", "puffing", { type: "steam", phase: "waitsForStop" }, false],
  ["steam", "pouringDone", { type: "steam", phase: "ending" }, false],
  ["hotWater", "pouring", { type: "hotWater", phase: "pouring" }, true],
  ["flush", "pouring", { type: "flush", phase: "pouring" }, true],
  ["flush", "something new", { type: "flush", phase: "preparing" }, true],
  ["error", "errorNoAC", { type: "error", reason: "errorNoAC" }, false],
  ["error", "idle", { type: "error", reason: "idle" }, false],
  ["idle", "errorTSensor", { type: "error", reason: "errorTSensor" }, false],
  ["descaling", "idle", { type: "busy", task: "descaling" }, false],
  ["something new", "idle", { type: "busy", task: "something new" }, false],
])("%s and %s", ([state, substate, expected, making]) => {
  const result = toState({ state, substate } as Parameters<typeof toState>[0]);
  expect(result).toEqual(expected);
  expect(result && isMaking(result)).toBe(making);
});
