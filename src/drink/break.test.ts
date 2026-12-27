import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { BREAK_MS, noticeBreaks } from "./break.ts";

const MINUTE = 60_000;
const onBreak = vi.fn<() => void>();
let station: FakeStation;
let dispose = () => {};
function open() {
  station = createFakeStation();
  createRoot((end) => {
    dispose = end;
    noticeBreaks(station, onBreak);
  });
  flush();
}
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-10T09:00:00") });
  localStorage.clear();
  onBreak.mockClear();
  open();
});
afterEach(() => {
  dispose();
  localStorage.clear();
  vi.useRealTimers();
});
const touch = () => dispatchEvent(new Event("pointerdown"));

test("a break is 15 minutes without use, and comes once", () => {
  vi.advanceTimersByTime(14 * MINUTE);
  touch();
  vi.advanceTimersByTime(14 * MINUTE);
  expect(onBreak).not.toHaveBeenCalled();
  vi.advanceTimersByTime(60 * MINUTE);
  expect(onBreak).toHaveBeenCalledOnce();
  touch();
  vi.advanceTimersByTime(BREAK_MS);
  expect(onBreak).toHaveBeenCalledTimes(2);
});

test("the machine and the scale are used too, but not by a drift", () => {
  vi.advanceTimersByTime(10 * MINUTE);
  station.change({ machine: { readings: { state: { type: "steam", phase: "pouring" } } } });
  vi.advanceTimersByTime(20 * MINUTE);
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  vi.advanceTimersByTime(10 * MINUTE);
  station.change({ scale: { readings: { weight: 312 } } });
  vi.advanceTimersByTime(10 * MINUTE);
  expect(onBreak).not.toHaveBeenCalled();
  station.change({ scale: { readings: { weight: 311 } } });
  vi.advanceTimersByTime(5 * MINUTE);
  expect(onBreak).toHaveBeenCalledOnce();
});

test("a tablet that slept notices at once, before the touch counts", () => {
  touch();
  // No timers ran meanwhile.
  vi.setSystemTime(Date.parse("2027-01-10T11:00:00"));
  expect(onBreak).not.toHaveBeenCalled();
  touch();
  expect(onBreak).toHaveBeenCalledOnce();
});

test("closing Ritual overnight is a break, and closing it for a moment isn't", () => {
  touch();
  dispose();
  vi.advanceTimersByTime(MINUTE);
  open();
  expect(onBreak).not.toHaveBeenCalled();
  dispose();
  vi.advanceTimersByTime(BREAK_MS);
  open();
  expect(onBreak).toHaveBeenCalledOnce();
});
