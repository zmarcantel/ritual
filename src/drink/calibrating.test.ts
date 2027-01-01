import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { withDrink } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Run } from "../station/runs.ts";
import { createCalibrating, LONGEST, type Calibrating } from "./calibrating.ts";
import { createDrink, type Drink } from "./drink.ts";

let station: FakeStation;
let kitchen: Kitchen;
let calibrating: Calibrating;
let drink: Drink;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation();
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    calibrating = createCalibrating(station, kitchen);
    drink = createDrink(station, kitchen, () => calibrating.milk !== undefined);
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
function act(what: () => void) {
  what();
  flush();
}
function steam(number: number, seconds: number, phase: Run["phase"] = "over") {
  station.change({ runs: { latest: { number, what: "steam", phase, seconds, volume: 0, weight: undefined } } });
}
async function weigh(grams: number) {
  act(() => calibrating.begin("whole"));
  await calibrating.zero();
  flush();
  act(() => calibrating.measured({ grams, by: "scale" }));
}
const whole = () => kitchen.milks.now.all.find(({ id }) => id === "whole");

test("from the pitcher to what it means for a drink", async () => {
  await weigh(122);
  expect(calibrating.settings.steam).toEqual({ flow: 0.8, temperature: 160, seconds: LONGEST });
  steam(1, 21, "running");
  expect(calibrating.step.type).toBe("steaming");
  act(() => calibrating.close());
  expect(calibrating.milk).toBeDefined();
  steam(1, 21);
  // As much as is steamed for a Flat White, and not only what's in it.
  expect(calibrating.outcome).toEqual({ grams: 160, before: 30, after: 28, replaced: [] });
  // It got hotter than that, so it's faster.
  act(() => calibrating.changeHighest(65));
  expect(calibrating.outcome?.after).toBe(25);
  act(() => calibrating.save(false));
  expect(calibrating.milk).toBeUndefined();
  expect(whole()).toMatchObject({ pace: 21 / (122 * 61), calibratedAt: { flow: 0.8, temperature: 160 } });
  expect(kitchen.milks.now.all[1]?.pace).not.toBe(whole()?.pace);
});

test("milk that was poured up to a line counts like milk that was weighed", () => {
  act(() => calibrating.begin("whole"));
  act(() => calibrating.measured({ grams: 155, by: "lines" }));
  steam(1, 26);
  expect(calibrating.step).toMatchObject({ type: "result", amount: { grams: 155, by: "lines" } });
  act(() => calibrating.save(false));
  expect(whole()).toMatchObject({ pace: 26 / (155 * 56), calibratedAt: { flow: 0.8, temperature: 160 } });
});

test("it says which drinks lose their own time, and can be for other milks too", async () => {
  act(() => kitchen.drinks.change((now) => withDrink(now, "cappuccino", { ownTimes: { whole: 27 / 160 } })));
  await weigh(122);
  steam(1, 21);
  expect(calibrating.outcome?.replaced).toEqual([{ name: "Cappuccino", before: 27, after: 28 }]);
  act(() => calibrating.save(true));
  expect(kitchen.drinks.now.of.cappuccino.ownTimes).toEqual({});
  expect(kitchen.milks.now.all.every(({ pace }) => pace === whole()?.pace)).toBe(true);
});

test("milk that starts warmer takes longer for each degree that's left", async () => {
  await weigh(122);
  act(() => calibrating.changeStart(9));
  steam(1, 21);
  act(() => calibrating.save(false));
  expect(whole()?.pace).toBeCloseTo(21 / (122 * 51));
  // It usually is, so its drinks take that into account, and so does the next time.
  expect(whole()?.start).toBe(9);
  expect(drink.milk.time).toBe(Math.round((21 / 122) * drink.milk.inPitcher));
  act(() => calibrating.begin("whole"));
  expect(calibrating.start).toBe(9);
});

test("milk that was only warmer this time leaves the drinks as cold as before", async () => {
  await weigh(122);
  act(() => calibrating.changeStart(9));
  act(() => calibrating.changeIsUsualStart(false));
  steam(1, 21);
  const said = calibrating.outcome?.after;
  act(() => calibrating.save(false));
  expect(whole()).toMatchObject({ start: 4, pace: 21 / (122 * 51) });
  expect(said).toBe(Math.round((21 / (122 * 51)) * 56 * 160));
});

test("a purge doesn't count", async () => {
  await weigh(122);
  steam(1, 3);
  expect(calibrating.step).toEqual({ type: "ready", amount: { grams: 122, by: "scale" } });
});

test("in the middle of a drink, it leaves the drink alone", async () => {
  act(() => drink.become("hotChocolate"));
  act(() => drink.open("milk"));
  await weigh(122);
  steam(1, 38, "running");
  expect([drink.stage, drink.run]).toEqual(["milk", undefined]);
  steam(1, 38);
  act(() => calibrating.save(false));
  expect([drink.stage, drink.added]).toEqual(["milk", 0]);
  steam(2, 38);
  expect(drink.stage).toBe("done");
});
