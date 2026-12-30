import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Run } from "../station/runs.ts";
import type { Shot } from "../station/shots.ts";
import { learnWater, SETTLES_MS } from "./learn-water.ts";

let station: FakeStation;
let kitchen: Kitchen;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation({ machine: { water: { level: 30 } } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    learnWater(station, kitchen);
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
const wait = (ms = SETTLES_MS) => {
  vi.advanceTimersByTime(ms);
  flush();
};
const level = (level: number) => station.change({ machine: { water: { level } } });
const steam: Run = {
  number: 1,
  what: "steam",
  phase: "running",
  seconds: 25,
  volume: 0,
  weight: undefined,
  furthestStep: 0,
  secondsAtStep: 0,
};
const start = (part: Partial<Run> = {}) => station.change({ runs: { latest: { ...steam, ...part } } });
const end = (part: Partial<Run> = {}) => start({ ...part, phase: "over" });

test("steam is measured by its ml, once the level has settled", () => {
  start();
  level(29);
  end();
  level(28.5);
  wait(SETTLES_MS - 100);
  expect(kitchen.waterUse.now.steam).toBeUndefined();
  wait(100);
  // 25s at 0.8ml/s.
  expect(kitchen.waterUse.now.steam).toEqual({ mm: 1.5, size: 20, times: 1 });
});

test("an espresso is measured by its dose and what's in the cup", () => {
  const shot = { number: 1, seconds: 28, weight: 37, recipe: { dose: 18, targetYield: 36 }, samples: [] };
  const change = (phase: Shot["phase"]) => station.change({ shots: { latest: { ...shot, phase } as unknown as Shot } });
  change("pouring");
  level(28);
  change("settling");
  wait();
  expect(kitchen.waterUse.now.espresso).toBeUndefined();
  change("over");
  wait();
  expect(kitchen.waterUse.now.espresso).toEqual({ mm: 2, size: 55, times: 1 });
});

test("hot water is measured by what came out, and a flush as one", () => {
  start({ what: "hotWater" });
  level(22);
  end({ what: "hotWater", weight: 200 });
  wait();
  expect(kitchen.waterUse.now.hotWater).toEqual({ mm: 8, size: 200, times: 1 });
  start({ what: "flush", number: 2 });
  level(20);
  end({ what: "flush", number: 2 });
  wait();
  expect(kitchen.waterUse.now.flush).toEqual({ mm: 2, size: 1, times: 1 });
});

test("a tank that's filled meanwhile teaches nothing", () => {
  start();
  level(29);
  level(29.5);
  level(45);
  level(44);
  end();
  wait();
  // Also when it's lower in the end than it was.
  start({ number: 2 });
  level(38);
  level(40);
  end({ number: 2 });
  wait();
  expect(kitchen.waterUse.now.steam).toBeUndefined();
  // The next one counts again.
  start({ number: 3 });
  level(39);
  end({ number: 3 });
  wait();
  expect(kitchen.waterUse.now.steam?.times).toBe(1);
});

test("what one leaves is what the next one starts with", () => {
  start();
  level(28);
  end();
  wait(1_000);
  level(27.5);
  start({ number: 2, what: "flush" });
  level(26);
  end({ number: 2, what: "flush" });
  wait();
  expect(kitchen.waterUse.now).toMatchObject({ steam: { mm: 2.5 }, flush: { mm: 1.5 } });
});

test("a tank that's filled between two changes neither", () => {
  start();
  level(28);
  end();
  wait();
  level(45);
  start({ number: 2, what: "flush" });
  level(44);
  end({ number: 2, what: "flush" });
  wait();
  expect(kitchen.waterUse.now).toMatchObject({ steam: { mm: 2 }, flush: { mm: 1 } });
});

test("a level that never stands still is no reason not to learn", () => {
  const sway = () => [0.5, -0.5].forEach((by) => (level(30 + by), wait(1_000)));
  sway();
  level(30);
  start();
  level(28);
  end();
  for (let second = 0; second < SETTLES_MS / 1_000; second++) {
    level(second % 2 ? 28.4 : 27.6);
    wait(1_000);
  }
  expect(kitchen.waterUse.now.steam?.times).toBe(1);
});

test("a purge, or a machine that went quiet meanwhile, teaches nothing", () => {
  start({ seconds: 3 });
  level(29);
  end({ seconds: 3 });
  wait();
  start({ number: 2 });
  station.change({ machine: { water: undefined } });
  level(27);
  end({ number: 2 });
  wait();
  expect(kitchen.waterUse.now.steam).toBeUndefined();
});
