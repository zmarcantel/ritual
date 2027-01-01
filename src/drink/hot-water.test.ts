import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Run } from "../station/runs.ts";
import { createHotWater, type HotWater } from "./hot-water.ts";
import { milliliters } from "../kitchen/units.ts";

let station: FakeStation;
let kitchen: Kitchen;
let hotWater: HotWater;
let dispose: () => void;
const start = vi.fn<(name: string, seconds: number) => void>();
beforeEach(() => {
  vi.useFakeTimers();
  start.mockClear();
  station = createFakeStation();
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    hotWater = createHotWater(station, kitchen, { running: [], ready: [], start, takeOut() {}, seen() {} });
  });
  flush();
  // Whole numbers are easier to read: 190ml.
  kitchen.preferences.change((now) => ({ ...now, units: { ...now.units, water: "ml" } }));
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
function pour(number: number, weight: number | undefined, phase: Run["phase"] = "over", volume = 0) {
  station.change({ runs: { latest: { number, what: "hotWater", phase, seconds: 9, volume, weight } } });
}
const chooseMug = (chosen: string) => {
  kitchen.mugs.change((now) => ({ ...now, chosen }));
  flush();
};
const asked = () => hotWater.settings.hotWater?.volume;

test("a full mug starts to steep, and the next is a new one", () => {
  expect(hotWater.settings.hotWater).toEqual({ temperature: 80, flow: 8, volume: 190, seconds: 46 });
  pour(1, 60, "running");
  expect([hotWater.poured, hotWater.run?.number]).toEqual([60, 1]);
  pour(1, 186);
  expect(start.mock.calls).toEqual([["Green Tea", 120]]);
  expect([hotWater.poured, hotWater.isPartlyPoured, asked()]).toEqual([0, false, 190]);
});

test("a pour that's stopped remembers what's in the mug, and the next adds the rest", () => {
  pour(1, 80);
  expect([hotWater.poured, hotWater.isPartlyPoured, asked()]).toEqual([80, true, 110]);
  // Decaid zeroes the scale again for each one.
  pour(2, 50, "running");
  expect([hotWater.poured, hotWater.isPartlyPoured]).toEqual([130, false]);
  expect(start).not.toHaveBeenCalled();
  pour(2, 108);
  expect(start).toHaveBeenCalledOnce();
});

test("what's in it can be enough, or forgotten", () => {
  pour(1, 80);
  hotWater.startOver();
  flush();
  expect([hotWater.poured, start.mock.calls.length]).toEqual([0, 0]);
  pour(2, 80);
  hotWater.finish();
  flush();
  expect([hotWater.poured, start.mock.calls.length]).toEqual([0, 1]);
});

test("a drip isn't a mug", () => {
  pour(1, 3);
  expect([hotWater.poured, hotWater.isPartlyPoured]).toEqual([0, false]);
});

test("a large mug takes several pours, because the machine can't count that far", () => {
  chooseMug("large");
  expect([hotWater.pours, asked()]).toEqual([2, 190]);
  pour(1, 189);
  expect([hotWater.pours, asked()]).toEqual([1, 191]);
  pour(2, 190);
  expect(start).toHaveBeenCalledOnce();
});

test("without a scale, the machine's own count is what there is", () => {
  station.change({ scale: undefined });
  pour(1, 20, "over", 100);
  expect(hotWater.poured).toBe(100);
});

test("another amount is only for this mug, and milk needs room", () => {
  hotWater.changeAmount(milliliters(240));
  hotWater.leaveRoom(true);
  flush();
  expect([hotWater.was, asked()]).toEqual([190, 210]);
  pour(1, 210);
  expect([hotWater.was, hotWater.amount]).toEqual([undefined, 190]);
});

test("what has nothing to take out doesn't steep", () => {
  kitchen.teas.change((now) => ({ ...now, chosen: "cocoa" }));
  flush();
  pour(1, 190);
  expect(start).not.toHaveBeenCalled();
  expect(hotWater.poured).toBe(0);
});
