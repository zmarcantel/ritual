import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createKitchen } from "../kitchen/kitchen.ts";
import type { Screen } from "./asleep.ts";
import { createBrightness } from "./brightness.ts";
import { createRingLight, isRingLit } from "../camera/ring-light.ts";

let dispose: () => void;
const [isAiming, setIsAiming] = createSignal(false);
beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 30, 21, 58) }));
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

async function pass(ms = 0): Promise<void> {
  flush();
  await vi.advanceTimersByTimeAsync(ms);
  flush();
}
/** A tablet that does what it's told, and is at 70% before Ritual dims it. */
async function setUp(kept: object = {}) {
  let brightness = 70;
  const station = createFakeStation({ store: { all: kept } });
  station.commands.brightness.mockImplementation(async () => brightness);
  station.commands.setBrightness.mockImplementation(async (now) => void (brightness = now));
  const [screen, setScreen] = createSignal<Screen>("awake");
  createRoot((end) => {
    dispose = end;
    const sleeping = {
      get screen() {
        return screen();
      },
      ask: () => {},
      leave: () => {},
    };
    createBrightness(station, createKitchen(station), sleeping);
    createRingLight(isAiming);
  });
  await pass();
  return { station, setScreen, now: () => brightness, change: (to: number) => void (brightness = to) };
}

test("it's dim by day, dark at night, and as it was for whoever taps", async () => {
  const { setScreen, now, change, station } = await setUp();
  change(70);
  setScreen("asleep");
  await pass();
  expect(now()).toBe(40);
  await pass(0);
  expect(station.commands.keep).toHaveBeenLastCalledWith("brightness", { usual: 70 });
  await pass(3 * 60_000);
  expect(now()).toBe(0);
  setScreen("asking");
  await pass();
  expect(now()).toBe(70);
  setScreen("asleep");
  await pass();
  expect(now()).toBe(0);
  setScreen("awake");
  await pass();
  expect(now()).toBe(70);
});

test("for a photo it's as bright as it can be, and then as it was", async () => {
  const { setScreen, now } = await setUp();
  const before = now();
  setIsAiming(true);
  await pass();
  // At 100 it would be up to the tablet.
  expect(now()).toBe(99);
  setScreen("asleep");
  await pass();
  expect(now()).toBe(40);
  setScreen("awake");
  await pass();
  expect(now()).toBe(99);
  setIsAiming(false);
  await pass();
  expect(now()).toBe(before);
});

test("somebody can have less light, or none", async () => {
  const { now } = await setUp({ ringLight: { size: 10, brightness: 60 } });
  setIsAiming(true);
  await pass();
  expect(now()).toBe(60);
  setIsAiming(false);
});

test("the light is off once what wanted it is gone", async () => {
  await setUp();
  setIsAiming(true);
  await pass();
  expect(isRingLit()).toBe(true);
  dispose();
  flush();
  expect(isRingLit()).toBe(false);
  setIsAiming(false);
});

test("opening Ritual sets it back, also if it was closed while the screen was dim", async () => {
  const { now } = await setUp({ brightness: { usual: 85 } });
  expect(now()).toBe(85);
});

test("somebody's own choice counts", async () => {
  const { setScreen, now } = await setUp({ screensaver: { brightnessByDay: 100, brightnessAtNight: 10 } });
  setScreen("asleep");
  await pass();
  expect(now()).toBe(100);
  await pass(3 * 60_000);
  expect(now()).toBe(10);
});

test("a tap while it's being dimmed isn't lost", async () => {
  const { setScreen, now, change } = await setUp();
  change(70);
  setScreen("asleep");
  flush();
  setScreen("asking");
  await pass();
  expect(now()).toBe(70);
});

test("Decaid is told again after it was gone, because it forgets", async () => {
  const { station, setScreen, now, change } = await setUp();
  setScreen("asleep");
  await pass();
  station.change({ connection: { type: "lost" } });
  await pass();
  change(100);
  station.change({ connection: { type: "ready" } });
  await pass();
  expect(now()).toBe(40);
});

test("a night that begins while Decaid is asked how bright it is still ends dark", async () => {
  // As it is already, so that nothing tells Decaid again once it has answered.
  const { station, setScreen, now } = await setUp({ brightness: { usual: 70 } });
  const answer = Promise.withResolvers<number>();
  station.commands.brightness.mockImplementation(() => answer.promise);
  setScreen("asleep");
  await pass();
  await pass(3 * 60_000);
  answer.resolve(70);
  await pass();
  expect(now()).toBe(0);
});
