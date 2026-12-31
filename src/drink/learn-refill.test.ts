import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { learnRefill, STAYS_MS } from "./learn-refill.ts";

let station: FakeStation;
let kitchen: Kitchen;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation({ machine: { water: { level: 9.2 } } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    learnRefill(station, kitchen);
  });
  flush();
  stay();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
function stay(ms = STAYS_MS): void {
  vi.advanceTimersByTime(ms);
  flush();
}
const level = (...levels: readonly number[]) => {
  for (const level of levels) station.change({ machine: { water: { level } } });
};
const refill = () => kitchen.waterUse.now.refill;

test("a refill counts where it ends, once it stays there", () => {
  // As a real tank was filled, within three seconds.
  level(24.4, 33.2, 38.4, 41.3, 43.1);
  stay(STAYS_MS - 1);
  expect(refill()).toBeUndefined();
  level(43.5);
  stay(1);
  expect(refill()).toEqual({ mm: 43.5, size: 1, times: 1 });
  // It goes on creeping up, and down again overnight.
  for (const now of [44.9, 45.1, 44, 43.1, 42.8]) {
    level(now);
    stay();
  }
  expect(refill()?.times).toBe(1);
});

test("a tank that was out and is put back as it was isn't a refill, however long it took", () => {
  level(0.03);
  stay(5 * STAYS_MS);
  level(9.4);
  stay();
  expect(refill()).toBeUndefined();
  level(0.03);
  stay();
  level(40);
  stay();
  expect(refill()?.mm).toBe(40);
});

test("a refill while the connection was gone counts too", () => {
  station.change({ machine: undefined });
  stay();
  station.change({ machine: { water: { level: 41 } } });
  flush();
  stay();
  expect(refill()?.mm).toBe(41);
});
