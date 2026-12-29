import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { DrinkKind } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { createMilk } from "./milk.ts";
import { density, grams, USUAL_MILK } from "../kitchen/units.ts";
import { createTurned, type Turned } from "./turned.ts";
import { withMilk } from "../kitchen/milks.ts";

const PITCHER = 312;
let station: FakeStation;
let kitchen: Kitchen;
let turned: Turned;
let milk: ReturnType<typeof createMilk>;
let become: (kind: DrinkKind) => void;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation();
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    const [kind, setKind] = createSignal<DrinkKind>("flatWhite");
    become = (next) => {
      setKind(next);
      flush();
    };
    turned = createTurned(kitchen, kind);
    milk = createMilk(
      station,
      kitchen,
      kind,
      turned,
      () => true,
      () => undefined,
    );
  });
  flush();
  // Most of these are about time, and the tests of the pitcher's own amount turn it on.
  setLeast(0);
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
function on(weight: number, seconds = 2) {
  station.change({ scale: { readings: { weight } } });
  vi.advanceTimersByTime(seconds * 1_000);
  flush();
}
function act(what: () => void) {
  what();
  flush();
}
const setLeast = (least: number) => act(() => step().makeLeast(grams(least)));
const pour = (grams: number) => {
  on(PITCHER);
  on(PITCHER + grams);
};
const step = () => milk.step;

test("the time follows the milk, and the extra time follows that", () => {
  expect([step().time, step().extra, step().end]).toEqual([25, 4, 29]);
  become("latte");
  expect([step().target, step().time]).toEqual([180, 34]);
  act(() => kitchen.milks.change((now) => ({ ...now, chosen: "oat" })));
  expect(step().time).toBe(32);
});

test("what's really in the pitcher decides, unless it's close", () => {
  pour(133);
  expect([step().grams, step().isFitted, step().time]).toEqual([133, false, 25]);
  on(PITCHER + 150);
  expect([step().grams, step().isFitted, step().time, step().usualTime]).toEqual([150, true, 29, 25]);
  act(() => kitchen.steamOptions.change((now) => ({ ...now, fitsTime: false })));
  expect([step().isFitted, step().time]).toEqual([false, 25]);
});

test("while it's pouring, the weight runs and the time doesn't", () => {
  on(PITCHER);
  on(PITCHER + 50, 0.3);
  expect([step().grams, step().time]).toEqual([50, 25]);
});

test("a changed time is for every drink with this milk", () => {
  act(() => step().changeTime(27));
  expect([step().time, step().was, step().hasOwnTime]).toEqual([27, 25, false]);
  become("latte");
  expect(step().time).toBe(37);
  act(() => step().changeTime(34));
  become("flatWhite");
  expect([step().time, step().was]).toEqual([25, undefined]);
  // And none of it is saved.
  act(() => step().changeTime(27));
  act(() => turned.forget());
  expect([step().time, step().was]).toEqual([25, undefined]);
});

test("or only for this one, and the other way around", () => {
  act(() => step().setOwnTime(true));
  act(() => step().changeTime(27));
  expect([step().time, step().hasOwnTime]).toEqual([27, true]);
  become("latte");
  expect(step().time).toBe(34);
  become("flatWhite");
  act(() => step().setOwnTime(false));
  expect([step().time, step().hasOwnTime]).toEqual([27, false]);
  become("latte");
  expect(step().time).toBe(37);
});

test("a time that's changed for more milk is still right for less", () => {
  pour(260);
  expect(step().time).toBe(49);
  act(() => step().changeTime(52));
  expect([step().time, step().usualTime]).toEqual([52, 26]);
});

test("a pitcher that couldn't be zeroed is still there", async () => {
  station.commands.tare.mockResolvedValueOnce({ type: "unreachable" });
  on(PITCHER);
  await step().zero();
  flush();
  expect(step().weighing.type).toBe("pitcher");
  await step().zero();
  on(0);
  on(130);
  expect([step().weighing.type, step().grams]).toEqual(["weighed", 130]);
});

test("a time is an estimate until the milk is calibrated, or somebody sets it", () => {
  expect(step().isEstimate).toBe(true);
  const calibratedAt = { flow: 0.8, temperature: 160 };
  act(() => kitchen.milks.change((now) => withMilk(now, "whole", { calibratedAt })));
  expect(step().isEstimate).toBe(false);
  act(() => kitchen.milks.change((now) => ({ ...now, chosen: "oat" })));
  expect(step().isEstimate).toBe(true);
  act(() => step().changeTime(33));
  expect(step().isEstimate).toBe(false);
});

test("another steam than it was calibrated with makes the time doubtful", () => {
  const calibratedAt = { flow: 0.8, temperature: 160 };
  act(() => kitchen.milks.change((now) => ({ ...now, all: now.all.map((each) => ({ ...each, calibratedAt })) })));
  expect(step().isCalibrationOff).toBe(false);
  act(() => step().changeSteam({ flow: 1 }));
  expect(step().isCalibrationOff).toBe(true);
});

/** Steams for this long, and that's enough. */
function steam(seconds: number) {
  act(() => milk.remember(seconds));
}

test("somebody who stops early again and again is asked about it once", () => {
  steam(21);
  steam(25);
  steam(20);
  expect(step().habit).toBeUndefined();
  steam(21);
  expect(step().habit).toEqual({ isEarly: true, count: 3, of: 4, seconds: 21 });
  act(() => step().answerHabit(true));
  expect([step().time, step().habit]).toEqual([21, undefined]);
});

test("or late, but not when the machine stopped it", () => {
  for (const seconds of [29, 29, 29, 28.6]) steam(seconds);
  expect(step().habit).toBeUndefined();
  for (const seconds of [27, 27, 27]) steam(seconds);
  expect(step().habit).toMatchObject({ isEarly: false, seconds: 27 });
  act(() => step().answerHabit(false));
  expect([step().time, step().habit]).toEqual([25, undefined]);
});

test("another milk after some steaming is a new pitcher", () => {
  pour(130);
  act(() => milk.setSteamed(9));
  act(() => kitchen.milks.change((now) => ({ ...now, chosen: "oat" })));
  expect([milk.steamed(), step().weighing.type]).toEqual([0, "waiting"]);
});

test("a pitcher that's put back after some steaming still has the milk that was poured, without the water from the steam", () => {
  pour(180);
  on(0);
  act(() => milk.setSteamed(30));
  const { time } = step();
  on(PITCHER + 213);
  expect([step().grams, step().time]).toEqual([180, time]);
  // Another milk is weighed again.
  act(() => kitchen.milks.change((now) => ({ ...now, chosen: "oat" })));
  on(0);
  pour(150);
  expect(step().grams).toBe(150);
});

test("a zero that nobody confirmed, but that the scale shows, has worked", async () => {
  station.commands.tare.mockImplementationOnce(() => {
    on(0);
    on(130);
    return Promise.resolve({ type: "unconfirmed" });
  });
  on(PITCHER);
  expect(await step().zero()).toEqual({ type: "done" });
  expect(step().weighing.type).toBe("weighed");
});

test("a pitcher needs more milk than a small drink, and the time is for what's steamed", () => {
  setLeast(150);
  expect([step().target, step().inDrink, step().time, step().isTooLittle]).toEqual([150, 130, 29, false]);
  act(() => step().changeInDrink(grams(170)));
  expect([step().target, step().inDrink]).toEqual([170, 170]);
  become("latte");
  expect([step().target, step().inDrink]).toEqual([180, 180]);
});

test("the minimum is a volume, so a lighter milk needs fewer grams of it", () => {
  setLeast(160);
  const lighter = density(1);
  act(() => kitchen.milks.change((now) => withMilk(now, step().milk.id, { density: lighter })));
  expect([step().least, step().target]).toEqual([155, 155]);
  // Setting it with this milk is the same volume for the others.
  setLeast(200);
  expect(step().least).toBe(200);
  act(() => kitchen.milks.change((now) => withMilk(now, step().milk.id, { density: USUAL_MILK })));
  expect(step().least).toBe(206);
});

test("somebody can steam another amount for this drink, and is only warned", () => {
  setLeast(150);
  on(PITCHER);
  act(() => step().changeTarget(grams(100)));
  expect([step().target, step().inDrink, step().isTooLittle]).toEqual([100, 100, true]);
  // The drink's own amount is still there.
  act(() => step().changeTarget(grams(200)));
  expect([step().target, step().inDrink, step().isTooLittle]).toEqual([200, 130, false]);
  become("latte");
  expect(step().target).toBe(180);
  become("flatWhite");
  act(() => step().changeTarget(grams(100)));
  act(() => step().changeInDrink(grams(110)));
  expect([step().target, step().inDrink]).toEqual([110, 110]);
  act(() => milk.forget());
  expect([step().target, step().inDrink, step().isTooLittle]).toEqual([150, 110, false]);
});

test("what's left over goes by what was poured in, and a few grams don't count", () => {
  setLeast(160);
  expect([step().inPitcher, step().leftover]).toEqual([160, 30]);
  pour(170);
  expect([step().inPitcher, step().leftover]).toEqual([170, 40]);
  on(PITCHER + 133);
  expect(step().leftover).toBe(0);
  become("latte");
  expect(step().leftover).toBe(0);
});

test("too little in the pitcher is said once it's poured, and not while it's running in", () => {
  setLeast(150);
  on(PITCHER);
  on(PITCHER + 100, 0.3);
  expect(step().isTooLittle).toBe(false);
  on(PITCHER + 100);
  expect([step().isTooLittle, step().time]).toEqual([true, 19]);
  on(PITCHER + 145);
  expect(step().isTooLittle).toBe(false);
});
