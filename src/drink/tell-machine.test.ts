import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { DeviceId } from "../station/devices.ts";
import { SEND_AFTER_MS } from "./draft.ts";
import { tellMachine, TRY_AGAIN_MS } from "./tell-machine.ts";

let station: FakeStation;
let setSeconds: (seconds: number) => void;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation();
  createRoot((end) => {
    dispose = end;
    const [seconds, set] = createSignal(29);
    setSeconds = set;
    tellMachine(station, () => ({ steam: { seconds: seconds() } }));
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
const wait = async (ms = SEND_AFTER_MS) => {
  flush();
  await vi.advanceTimersByTimeAsync(ms);
  flush();
};
const told = () => station.commands.changeSettings.mock.calls.map(([change]) => change.steam?.seconds);

test("the machine hears of it at the start, and then of the last change", async () => {
  await wait();
  setSeconds(30);
  flush();
  setSeconds(31);
  await wait();
  expect(told()).toEqual([29, 31]);
});

test("not while it runs, but right after", async () => {
  await wait();
  station.change({ machine: { readings: { state: { type: "steam", phase: "pouring" } } } });
  setSeconds(35);
  await wait();
  expect(told()).toEqual([29]);
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  await wait();
  expect(told()).toEqual([29, 35]);
});

test("another skin's change stays, and another machine is told", async () => {
  await wait();
  station.change({ machine: { settings: { steam: { seconds: 60 } } } });
  await wait();
  expect(told()).toEqual([29]);
  station.change({ machine: { id: "another" as DeviceId } });
  await wait();
  expect(told()).toEqual([29, 29]);
});

test("it tries again until it's heard", async () => {
  station.commands.changeSettings.mockResolvedValueOnce({ type: "unreachable" });
  await wait();
  await wait(TRY_AGAIN_MS);
  expect(told()).toEqual([29, 29]);
});
