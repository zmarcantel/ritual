import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { Tank } from "../drink/tank.ts";
import type { MachineState } from "../station/machine-state.ts";
import { createSleeping } from "./asleep.ts";
import { createFillNotice, type FillNotice } from "./fill-notice.ts";

const NOW = new Date(2026, 11, 30, 21, 0).getTime();
const MINUTE = 60_000;
let station: FakeStation;
let notice: FillNotice;
let dispose: () => void;
let next: Date | undefined;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  next = new Date(2026, 11, 31, 6, 30);
  station = createFakeStation({ machine: { water: { level: 9 } }, rest: { sleeps: sleepsIn(30) } });
  createRoot((end) => {
    dispose = end;
    const tank: Pick<Tank, "needsFilling"> = {
      get needsFilling() {
        return (station.machine?.water?.level ?? 50) <= 15;
      },
    };
    const wakeUps = {
      get next() {
        return next;
      },
    };
    notice = createFillNotice(station, tank, wakeUps);
    createSleeping(station, () => notice.shown !== "beforeSleep");
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

const sleepsIn = (minutes: number, isAfterFilling = false) => ({
  at: vi.getMockedSystemTime()!.getTime() + minutes * MINUTE,
  isAfterFilling,
});
const wait = (minutes: number) => {
  vi.advanceTimersByTime(minutes * MINUTE);
  flush();
};
const become = (state: MachineState) => station.change({ machine: { readings: { state } } });
const fill = () => station.change({ machine: { water: { level: 45 } } });
const touch = () => {
  dispatchEvent(new Event("pointerdown"));
  flush();
};

test("it comes 10 minutes before the machine sleeps, once, and goes when the tank is filled", () => {
  wait(19.9);
  expect(notice.shown).toBeUndefined();
  wait(0.1);
  expect(notice.shown).toBe("beforeSleep");
  fill();
  expect(notice.shown).toBeUndefined();
});

test("closing it doesn't tell Decaid that somebody is there, and the next touch does", () => {
  wait(20);
  touch();
  expect(station.commands.touched).not.toHaveBeenCalled();
  notice.close();
  flush();
  expect(notice.shown).toBeUndefined();
  touch();
  expect(station.commands.touched).toHaveBeenCalledOnce();
  // It isn't said again and again to somebody who's there.
  station.change({ rest: { sleeps: sleepsIn(30) } });
  wait(25);
  expect(notice.shown).toBeUndefined();
});

test("when the machine sleeps after 10 minutes or less, it comes halfway", () => {
  station.change({ rest: { sleepsAfter: 6, sleeps: sleepsIn(6) } });
  wait(2.9);
  expect(notice.shown).toBeUndefined();
  wait(0.1);
  expect(notice.shown).toBe("beforeSleep");
});

test("without a wake-up time, or with enough water, there's nothing to say before it sleeps", () => {
  next = undefined;
  wait(25);
  expect(notice.shown).toBeUndefined();
  next = new Date(2026, 11, 31, 6, 30);
  fill();
  station.change({ rest: { sleeps: sleepsIn(30) } });
  wait(25);
  expect(notice.shown).toBeUndefined();
});

test("filling the tank doesn't put off the sleep, even if Decaid counts from the start again", () => {
  wait(20);
  notice.close();
  become({ type: "needsWater" });
  wait(1);
  fill();
  become({ type: "ready" });
  station.change({ rest: { sleeps: sleepsIn(30, true) } });
  wait(8.9);
  expect(station.commands.sleep).not.toHaveBeenCalled();
  wait(0.1);
  expect(station.commands.sleep).toHaveBeenCalledOnce();
});

test("whoever does something after filling it keeps the machine on", () => {
  wait(20);
  fill();
  station.change({ rest: { sleeps: sleepsIn(30, true) } });
  wait(2);
  // A touch, or something made.
  station.change({ rest: { sleeps: sleepsIn(30) } });
  wait(29);
  expect(station.commands.sleep).not.toHaveBeenCalled();
});

test("the machine sleeps with it open, and it's said again on waking if it's still so", () => {
  wait(20);
  become({ type: "sleeping" });
  expect(notice.shown).toBeUndefined();
  become({ type: "heating" });
  expect(notice.shown).toBe("afterWake");
  touch();
  expect(station.commands.touched).toHaveBeenCalledOnce();
  become({ type: "sleeping" });
  fill();
  become({ type: "heating" });
  expect(notice.shown).toBeUndefined();
});

test("what the machine makes has the screen", () => {
  wait(20);
  become({ type: "espresso", phase: "preparing" });
  expect(notice.shown).toBeUndefined();
});
