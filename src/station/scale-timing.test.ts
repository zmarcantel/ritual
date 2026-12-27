// What a scale makes of messages and answers that come late, incomplete or not at all.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ScriptedTransport } from "../../test/scripted-transport.ts";
import type { ScaleId } from "./devices.ts";
import { CONFIRM_WITHIN_MS } from "./live.ts";
import { createScale, listenToScale, SCALE_QUIET_AFTER_MS } from "./scale.ts";

const WEIGHT = "ws/v1/scale/snapshot";
const TARE = "PUT /api/v1/scale/tare";
const ok = { type: "ok", body: undefined } as const;

let decaid: ScriptedTransport;
let scale: ReturnType<typeof createScale>;
let channel: ReturnType<typeof listenToScale>;
beforeEach(() => {
  vi.useFakeTimers();
  decaid = new ScriptedTransport();
  scale = createScale(decaid, "one" as ScaleId);
  channel = listenToScale(decaid, { onReadings: scale.receive, onGone: scale.forget });
});
afterEach(() => {
  scale.close();
  channel.close();
  vi.useRealTimers();
});
const weigh = (weight: number) => decaid.send(WEIGHT, { weight, weightFlow: 2, battery: 80, timerValue: null });

test("each reading ends up in its own place, and the battery can be unknown", async () => {
  await weigh(18);
  expect(scale.readings).toEqual({ weight: 18, flow: 2, battery: 80 });
  await decaid.send(WEIGHT, { weight: 19, weightFlow: 3, battery: null });
  expect(scale.readings).toEqual({ weight: 19, flow: 3, battery: undefined });
});

test("when the scale goes quiet, there's no weight until it speaks again", async () => {
  await weigh(18);
  await vi.advanceTimersByTimeAsync(SCALE_QUIET_AFTER_MS - 1);
  await weigh(18);
  await vi.advanceTimersByTimeAsync(SCALE_QUIET_AFTER_MS - 1);
  expect(scale.readings?.weight).toBe(18);
  await vi.advanceTimersByTimeAsync(1);
  expect(scale.readings).toBeUndefined();
  await weigh(20);
  expect(scale.readings?.weight).toBe(20);
});

test("when Decaid says that it's gone, there's no weight at once", async () => {
  await decaid.send(WEIGHT, { status: "connected" });
  expect(scale.readings).toBeUndefined();
  await weigh(18);
  await decaid.send(WEIGHT, { status: "connected" });
  expect(scale.readings?.weight).toBe(18);
  await decaid.send(WEIGHT, { status: "disconnected" });
  expect(scale.readings).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

test("an incomplete weight doesn't count", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await decaid.send(WEIGHT, { weight: 18 });
  await decaid.send(WEIGHT, { weightFlow: 2 });
  expect(scale.readings).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(2);
  log.mockRestore();
});

test("a tare is done once the scale says that there's nearly nothing on it", async () => {
  await weigh(0);
  const settled = vi.fn<() => void>();
  const result = scale.tare().finally(settled);
  await decaid.answer(TARE, ok);
  // That it said 0 before doesn't count.
  expect(settled).not.toHaveBeenCalled();
  await weigh(18);
  await weigh(-18);
  expect(settled).not.toHaveBeenCalled();
  await weigh(-0.3);
  expect(await result).toEqual({ type: "done" });
});

test("a tare that doesn't work is unconfirmed, and one that Decaid doesn't allow says why", async () => {
  const unconfirmed = scale.tare();
  await decaid.answer(TARE, ok);
  await weigh(18);
  await vi.advanceTimersByTimeAsync(CONFIRM_WITHIN_MS);
  expect(await unconfirmed).toEqual({ type: "unconfirmed" });

  const refused = scale.tare();
  await decaid.answer(TARE, { type: "refused", status: 400, reason: "Tare blocked: a shot is in progress" });
  expect(await refused).toEqual({ type: "refused", reason: "Tare blocked: a shot is in progress" });
});

test("when the scale goes away, a tare ends and nothing is left running", async () => {
  await weigh(18);
  const result = scale.tare();
  await decaid.answer(TARE, ok);
  scale.close();
  expect(await result).toEqual({ type: "unconfirmed" });
  expect(vi.getTimerCount()).toBe(0);
});
