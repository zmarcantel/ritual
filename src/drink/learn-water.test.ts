import { readFileSync } from "node:fs";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { toState } from "../station/machine-state.ts";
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
const RUNS = { type: "steam", phase: "pouring" } as const;
const RESTS = { type: "ready" } as const;
const change = (part: Partial<Run>, state: typeof RUNS | typeof RESTS) =>
  station.change({ runs: { latest: { ...steam, ...part } }, machine: { readings: { state } } });
const start = (part: Partial<Run> = {}) => change(part, RUNS);
const end = (part: Partial<Run> = {}) => change({ ...part, phase: "over" }, RESTS);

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

const shot = { number: 1, seconds: 28, weight: 37, recipe: { dose: 18, targetYield: 36 }, samples: [] };
const changeShot = (phase: Shot["phase"], state: typeof RUNS | typeof RESTS) =>
  station.change({ shots: { latest: { ...shot, phase } as unknown as Shot }, machine: { readings: { state } } });

test("an espresso is measured by its dose and what's in the cup, from when the machine stops", () => {
  changeShot("pouring", RUNS);
  changeShot("settling", RESTS);
  level(28);
  wait();
  expect(kitchen.waterUse.now.espresso).toBeUndefined();
  // It creeps up while the last drops fall.
  level(28.5);
  changeShot("over", RESTS);
  expect(kitchen.waterUse.now.espresso).toEqual({ mm: 2, size: 55, times: 1 });
});

test("steam that starts while the last drops fall counts, and so does the shot", () => {
  changeShot("pouring", RUNS);
  changeShot("settling", RESTS);
  level(28);
  wait(2_000);
  start();
  level(33);
  changeShot("over", RUNS);
  expect(kitchen.waterUse.now.espresso?.mm).toBe(2);
  end();
  level(27);
  wait();
  expect(kitchen.waterUse.now.steam?.mm).toBe(1);
});

test("hot water is measured by what came out, and a flush as one", () => {
  start({ what: "hotWater" });
  end({ what: "hotWater", weight: 200 });
  level(22);
  wait();
  expect(kitchen.waterUse.now.hotWater).toEqual({ mm: 8, size: 200, times: 1 });
  start({ what: "flush", number: 2 });
  end({ what: "flush", number: 2 });
  level(20);
  wait();
  expect(kitchen.waterUse.now.flush).toEqual({ mm: 2, size: 1, times: 1 });
});

test("a tank that's filled meanwhile teaches nothing", () => {
  start();
  end();
  level(45);
  wait();
  // Also when it's lower in the end than it was.
  start({ number: 2 });
  end({ number: 2 });
  level(38);
  level(43);
  wait();
  expect(kitchen.waterUse.now.steam).toBeUndefined();
  // The next one counts again.
  start({ number: 3 });
  end({ number: 3 });
  level(42);
  wait();
  expect(kitchen.waterUse.now.steam?.times).toBe(1);
});

test("what the level does while the machine runs doesn't count", () => {
  start();
  [27, 36, 24].forEach(level);
  end();
  level(29);
  wait();
  expect(kitchen.waterUse.now.steam?.mm).toBe(1);
});

test("what one leaves is what the next one starts with", () => {
  start();
  end();
  level(28);
  wait(1_000);
  level(27.5);
  start({ number: 2, what: "flush" });
  end({ number: 2, what: "flush" });
  level(26);
  wait();
  expect(kitchen.waterUse.now).toMatchObject({ steam: { mm: 2.5 }, flush: { mm: 1.5 } });
});

test("a tank that's filled between two changes neither", () => {
  start();
  end();
  level(28);
  wait();
  level(45);
  start({ number: 2, what: "flush" });
  end({ number: 2, what: "flush" });
  level(44);
  wait();
  expect(kitchen.waterUse.now).toMatchObject({ steam: { mm: 2 }, flush: { mm: 1 } });
});

test("a level that never stands still is no reason not to learn", () => {
  const sway = () => [0.5, -0.5].forEach((by) => (level(30 + by), wait(1_000)));
  sway();
  level(30);
  start();
  end();
  level(28);
  for (let second = 0; second < SETTLES_MS / 1_000; second++) {
    level(second % 2 ? 28.4 : 27.6);
    wait(1_000);
  }
  expect(kitchen.waterUse.now.steam?.times).toBe(1);
});

test("a purge, or a machine that went quiet meanwhile, teaches nothing", () => {
  start({ seconds: 3 });
  end({ seconds: 3 });
  level(29);
  wait();
  start({ number: 2 });
  station.change({ machine: { water: undefined } });
  level(27);
  end({ number: 2 });
  wait();
  expect(kitchen.waterUse.now.steam).toBeUndefined();
});

/** A real DE1XL on 2026-12-30: an espresso of 20g and 39g, 35s of steam and a flush, soon after each other. */
test("a real drink teaches what each step took", () => {
  type Line = { ms: number; level?: number; state?: Parameters<typeof toState>[0] };
  const lines = readFileSync("test/recordings/water-levels.jsonl", "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Line);
  level(lines.find((line) => line.level)!.level!);
  let at = 0;
  let made: "espresso" | "steam" | "flush" | undefined;
  let number = 0;
  for (const line of lines) {
    wait(line.ms - at);
    at = line.ms;
    if (line.level !== undefined) level(line.level);
    const state = line.state && toState(line.state);
    if (!state) continue;
    station.change({ machine: { readings: { state } } });
    const isOver = !("phase" in state);
    if ("phase" in state && state.type !== "hotWater") {
      if (state.type !== made) number++;
      made = state.type;
    }
    if (made === "espresso") {
      const latest = {
        ...shot,
        weight: 39.3,
        recipe: { dose: 20, targetYield: 40 },
        phase: isOver ? "over" : "pouring",
      };
      station.change({ shots: { latest: latest as unknown as Shot } });
    } else if (made) {
      station.change({ runs: { latest: { ...steam, number, what: made, phase: isOver ? "over" : "running" } } });
    }
  }
  wait();
  const { espresso, steam: steamed, flush: flushed } = kitchen.waterUse.now;
  // The pump counted 88ml, and a millimeter is about 27ml.
  expect(espresso?.mm).toBeCloseTo(3.3, 1);
  // Too little: the level still creeps up from the shot.
  expect(steamed?.mm).toBeCloseTo(0.4, 1);
  expect(flushed?.mm).toBeCloseTo(1.2, 1);
  expect([espresso, steamed, flushed].map((one) => one?.times)).toEqual([1, 1, 1]);
});
