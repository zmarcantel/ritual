import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { ASKS_FOR_MS, BACK_AFTER_MS, createSleeping, type Sleeping } from "./asleep.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

let dispose: () => void;
function setUp(type: "ready" | "sleeping"): { station: FakeStation; sleeping: Sleeping } {
  const station = createFakeStation({ machine: { readings: { state: { type } } } });
  const sleeping = createRoot((end) => {
    dispose = end;
    return createSleeping(station);
  });
  flush();
  return { station, sleeping };
}
const become = (station: FakeStation, type: "ready" | "sleeping") =>
  station.change({ machine: { readings: { state: { type } } } });
const touch = () => {
  dispatchEvent(new Event("pointerdown"));
  flush();
};
const wait = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

test("the screensaver comes and goes with the machine, and stays while that's gone", () => {
  const { station, sleeping } = setUp("ready");
  expect(sleeping.screen).toBe("awake");
  become(station, "sleeping");
  expect(sleeping.screen).toBe("asleep");
  station.change({ machine: undefined });
  expect(sleeping.screen).toBe("asleep");
  become(station, "sleeping");
  expect(sleeping.screen).toBe("asleep");
  become(station, "ready");
  expect(sleeping.screen).toBe("awake");
});

test("what a tap brings goes by itself", () => {
  const { station, sleeping } = setUp("ready");
  become(station, "sleeping");
  sleeping.ask();
  wait(ASKS_FOR_MS - 1);
  expect(sleeping.screen).toBe("asking");
  wait(1);
  expect(sleeping.screen).toBe("asleep");
});

test("Ritual can be used while the machine sleeps, and the screensaver is back a minute after the last touch", () => {
  const { station, sleeping } = setUp("sleeping");
  expect(sleeping.screen).toBe("awake");
  wait(BACK_AFTER_MS - 1);
  touch();
  wait(BACK_AFTER_MS - 1);
  expect(sleeping.screen).toBe("awake");
  wait(1);
  expect(sleeping.screen).toBe("asleep");
  sleeping.leave();
  flush();
  expect(sleeping.screen).toBe("awake");
  wait(BACK_AFTER_MS);
  expect(sleeping.screen).toBe("asleep");
  // It's awake, so nothing is waiting to come back.
  become(station, "ready");
  wait(BACK_AFTER_MS * 2);
  expect(sleeping.screen).toBe("awake");
});

test("Decaid hears that somebody is there, but not while the machine sleeps", () => {
  const { station } = setUp("ready");
  touch();
  expect(station.commands.touched).toHaveBeenCalledOnce();
  become(station, "sleeping");
  touch();
  expect(station.commands.touched).toHaveBeenCalledOnce();
});
