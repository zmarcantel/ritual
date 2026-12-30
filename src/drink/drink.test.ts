import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import type { Run } from "../station/runs.ts";
import type { MachineState } from "../station/machine-state.ts";
import type { ShotId } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import { TIME_TO_POUR, createDrink, ENOUGH, FRESH_MS, type Drink } from "./drink.ts";

const RECIPE = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 };
const POURING = { type: "espresso", phase: "pouring" } as const;
const READY = { type: "ready" } as const;

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation();
  drink = createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    return createDrink(station, kitchen);
  });
  flush();
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

function shot(number: number, phase: Shot["phase"], weight = 36): Shot {
  return {
    number,
    id: `shot-${number}` as ShotId,
    phase,
    weight,
    seconds: 28,
    recipe: RECIPE,
    targetYield: 36,
    samples: [],
  };
}
const say = (state: MachineState, latest?: Shot) =>
  station.change({ machine: { readings: { state } }, ...(latest ? { shots: { latest } } : {}) });
function brew(number: number, weight?: number) {
  say({ type: "espresso", phase: "preparing" });
  say(POURING, shot(number, "pouring", 10));
  say(READY, shot(number, "over", weight));
}
function act(what: () => void) {
  what();
  flush();
}

test("it follows the machine from the tap to the end", () => {
  expect(drink.stage).toBe("setup");
  act(() => drink.open("brew"));
  expect(drink.stage).toBe("brew");
  say({ type: "espresso", phase: "preparing" });
  expect(drink.stage).toBe("pouring");
  expect(drink.shot).toBeUndefined();
  say(POURING, shot(1, "pouring", 10));
  expect(drink.shot?.number).toBe(1);
  say({ type: "espresso", phase: "ending" }, shot(1, "settling"));
  expect(drink.stage).toBe("settling");
  say(READY, shot(1, "over"));
  expect(drink.stage).toBe("done");
  expect(drink.lastShot).toBeUndefined();
  act(() => drink.startNew());
  expect([drink.stage, drink.shot, drink.lastShot?.number]).toEqual(["setup", undefined, 1]);
});

test("a tap without Next begins on Setup too, and one after a shot is the next drink", () => {
  brew(1);
  say({ type: "espresso", phase: "preparing" });
  expect([drink.stage, drink.shot, drink.lastShot?.number]).toEqual(["pouring", undefined, 1]);
  say(READY);
  // It was stopped before there was any water, so there's nothing to show for it.
  expect(drink.stage).toBe("brew");
});

test("far from its yield it was stopped early, which somebody can accept", () => {
  brew(1, 36 * ENOUGH - 0.1);
  expect(drink.stage).toBe("stoppedEarly");
  act(() => drink.accept());
  expect(drink.stage).toBe("done");
  brew(2, 36 * ENOUGH + 0.1);
  expect(drink.stage).toBe("done");
});

test("after one that was stopped early the old puck has to go, and it isn't compared with", () => {
  brew(1);
  brew(2, 7);
  expect(drink.lastShot?.number).toBe(1);
  act(() => drink.startNew());
  expect([drink.stage, drink.hasOldPuck, drink.lastShot?.number]).toEqual(["setup", true, 1]);
  say({ type: "espresso", phase: "preparing" });
  expect(drink.hasOldPuck).toBe(false);
});

test("the beans count as weighed when about the dose was on the scale, on Setup", () => {
  station.change({ scale: { readings: { weight: 14 } } });
  expect(drink.isWeighed).toBe(false);
  station.change({ scale: { readings: { weight: 17.6 } } });
  station.change({ scale: { readings: { weight: 0 } } });
  expect(drink.isWeighed).toBe(true);
  brew(1);
  act(() => drink.startNew());
  expect(drink.isWeighed).toBe(false);
  act(() => drink.open("brew"));
  station.change({ scale: { readings: { weight: 18 } } });
  expect(drink.isWeighed).toBe(false);
});

test("lifting the cup with the beans goes on to Brew, once", () => {
  const holds = (weight: number, ms: number) => {
    station.change({ scale: { readings: { weight } } });
    act(() => vi.advanceTimersByTime(ms));
  };
  holds(18.1, 2_000);
  expect(drink.stage).toBe("setup");
  holds(-84, 2_000);
  expect([drink.stage, drink.isWeighed]).toEqual(["brew", true]);
  // Somebody wants to change something after all.
  act(() => drink.open("setup"));
  act(() => vi.advanceTimersByTime(5_000));
  expect(drink.stage).toBe("setup");
});

test("starting over puts back what was changed, and can be undone", () => {
  act(() => drink.recipe.change({ grind: "2.2" }));
  act(() => drink.open("brew"));
  act(() => drink.startOver());
  expect([drink.stage, drink.recipe.grind]).toEqual(["setup", "2.4"]);
  act(() => drink.undo?.());
  expect([drink.stage, drink.recipe.grind, drink.undo]).toEqual(["brew", "2.2", undefined]);
  act(() => drink.startOver());
  act(() => drink.open("brew"));
  expect(drink.undo).toBeUndefined();
});

test("cleaning runs as an espresso, but isn't a drink", () => {
  station.change({ machine: { profile: { isForDrinking: false } } });
  say(POURING);
  expect(drink.stage).toBe("setup");
});

/** Steam or water, from the tap on. */
function run(number: number, what: Run["what"], amount: number, phase: Run["phase"] = "over") {
  const part = what === "steam" ? { seconds: amount, volume: 0 } : { seconds: 9, volume: amount };
  const now = { number, what, phase, weight: undefined, ...part };
  if (phase === "over") station.change({ runs: { latest: { ...now, phase: "running" } } });
  station.change({ runs: { latest: now } });
}
const steamFor = () => drink.settings.steam?.seconds;

test("a flat white wants its milk after the shot, and is done after that", () => {
  act(() => drink.become("flatWhite"));
  // To warm the wand. It isn't this drink's.
  run(1, "steam", 30);
  expect([drink.stage, drink.waitsFor, drink.settings]).toEqual(["setup", undefined, {}]);
  brew(1);
  expect([drink.stage, drink.waitsFor, steamFor()]).toEqual(["milk", "milk", 35]);
  run(2, "steam", 12, "running");
  expect([drink.stage, drink.added]).toEqual(["steaming", 12]);
  run(2, "steam", 25, "ending");
  expect(drink.stage).toBe("steaming");
  run(2, "steam", 25);
  expect([drink.stage, drink.waitsFor, drink.added]).toEqual(["done", undefined, 25]);
  // It's still in the pitcher.
  expect(drink.isToPour).toBe(true);
  act(() => drink.finish());
  expect([drink.isToPour, kitchen.milks.now.all[0]?.stops]).toEqual([false, [25 / 30]]);
  act(() => drink.startNew());
  expect([drink.kind, drink.stage, drink.added]).toEqual(["flatWhite", "setup", 0]);
});

test("a few seconds of steam only clean the wand, and a stop too soon can go on", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 4);
  expect([drink.stage, drink.added]).toEqual(["milk", 0]);
  run(2, "steam", 9);
  expect([drink.stage, drink.added, steamFor()]).toEqual(["steamStopped", 9, 26]);
  // The next tap does only the rest of it, and the machine knows before that.
  run(3, "steam", 9, "running");
  expect([drink.stage, drink.added, drink.isSteamed]).toEqual(["steaming", 18, true]);
  run(3, "steam", 9);
  expect([drink.stage, drink.added]).toEqual(["done", 18]);
});

test("an americano adds up its water, and either can be left out", () => {
  act(() => drink.become("americano"));
  brew(1);
  expect(drink.settings.hotWater).toEqual({ temperature: 80, flow: 6, volume: 150, seconds: 48 });
  station.change({ scale: undefined });
  run(1, "hotWater", 50);
  expect([drink.stage, drink.added, drink.settings.hotWater?.volume]).toEqual(["water", 50, 100]);
  run(2, "hotWater", 98);
  expect([drink.stage, drink.added]).toEqual(["done", 148]);
  act(() => drink.startNew());
  brew(2);
  act(() => drink.finish());
  expect([drink.stage, drink.added]).toEqual(["done", 0]);
});

test("another drink keeps the shot, and a hot chocolate can't", () => {
  brew(1);
  expect(drink.stage).toBe("done");
  act(() => drink.become("latte"));
  // The espresso was done, so that's about the next one.
  expect([drink.stage, drink.spareShot?.number]).toEqual(["setup", 1]);
  act(() => drink.useSpareShot());
  expect([drink.stage, drink.shot?.number, drink.spareShot]).toEqual(["milk", 1, undefined]);
  act(() => drink.become("americano"));
  expect([drink.stage, drink.shot?.number]).toEqual(["water", 1]);
  act(() => drink.become("hotChocolate"));
  expect([drink.stage, drink.shot]).toEqual(["setup", undefined]);
});

test("opening the milk step takes the espresso that was just pulled", () => {
  brew(1);
  act(() => drink.become("latte"));
  act(() => drink.open("brew"));
  act(() => drink.open("milk"));
  expect([drink.stage, drink.shot?.number, drink.spareShot]).toEqual(["milk", 1, undefined]);
  // From here it's as usual, so Setup is only to look at.
  act(() => drink.open("setup"));
  expect([drink.stage, drink.looksAt]).toEqual(["milk", "setup"]);
});

test("the last shot is offered for two minutes, and the milk step takes it after that too", () => {
  brew(1);
  act(() => vi.advanceTimersByTime(60_000));
  act(() => drink.become("latte"));
  // It counts from the end of the shot, and not from when the drink was chosen.
  act(() => vi.advanceTimersByTime(FRESH_MS - 60_001));
  expect(drink.isSpareShotFresh).toBe(true);
  act(() => vi.advanceTimersByTime(1));
  expect([drink.isSpareShotFresh, drink.spareShot?.number]).toEqual([false, 1]);
  act(() => drink.open("milk"));
  expect([drink.stage, drink.shot?.number]).toEqual(["milk", 1]);
});

test("without a shot, the milk step can't be opened", () => {
  act(() => drink.become("latte"));
  act(() => drink.open("milk"));
  expect([drink.stage, drink.shot]).toEqual(["setup", undefined]);
});

test("a hot chocolate has no shot, and a tap on espresso makes an espresso", () => {
  act(() => drink.become("hotChocolate"));
  act(() => drink.open("milk"));
  expect([drink.stage, drink.waitsFor]).toEqual(["milk", "milk"]);
  act(() => drink.open("setup"));
  expect(drink.stage).toBe("setup");
  act(() => drink.open("milk"));
  run(1, "steam", 38);
  expect(drink.stage).toBe("done");
  say({ type: "espresso", phase: "preparing" });
  expect([drink.kind, drink.stage]).toEqual(["espresso", "pouring"]);
});

test("after the shot, the earlier steps are only to look at", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  act(() => drink.open("brew"));
  expect([drink.stage, drink.looksAt]).toEqual(["milk", "brew"]);
  act(() => drink.open("milk"));
  expect(drink.looksAt).toBeUndefined();
  act(() => drink.open("setup"));
  run(1, "steam", 2, "running");
  expect(drink.looksAt).toBeUndefined();
});

test("the summary opens by itself once there was time to pour the milk", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 25);
  expect([drink.isToPour, drink.summaryIn]).toEqual([true, TIME_TO_POUR]);
  act(() => vi.advanceTimersByTime((TIME_TO_POUR - 1) * 1_000));
  expect([drink.isToPour, drink.summaryIn]).toEqual([true, 1]);
  act(() => vi.advanceTimersByTime(1_000));
  expect([drink.stage, drink.isToPour, drink.summaryIn]).toEqual(["done", false, undefined]);
});

test("steam that was stopped early waits, because somebody may want the rest", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 8);
  act(() => vi.advanceTimersByTime(TIME_TO_POUR * 2_000));
  expect([drink.stage, drink.summaryIn]).toEqual(["steamStopped", undefined]);
});

test("from the summary, somebody can look back at each step, and it stays open", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 25);
  act(() => drink.open("summary"));
  expect([drink.stage, drink.isToPour]).toEqual(["done", false]);
  for (const step of ["milk", "brew", "setup"] as const) {
    act(() => drink.open(step));
    act(() => vi.advanceTimersByTime(TIME_TO_POUR * 2_000));
    expect([drink.stage, drink.looksAt]).toEqual(["done", step]);
  }
  act(() => drink.open("summary"));
  expect(drink.looksAt).toBeUndefined();
  act(() => drink.open("milk"));
  act(() => drink.startNew());
  expect([drink.stage, drink.looksAt]).toEqual(["setup", undefined]);
});

test("milk that waits to be poured doesn't stop the next shot, and is gone with it", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 30);
  expect(drink.isToPour).toBe(true);
  say({ type: "espresso", phase: "preparing" });
  expect([drink.stage, drink.isToPour, drink.mistake]).toEqual(["pouring", false, undefined]);
});

test("another milk after a stop is a new pitcher", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 9);
  expect(drink.stage).toBe("steamStopped");
  act(() => kitchen.milks.change((now) => ({ ...now, chosen: "oat" })));
  expect([drink.stage, drink.added]).toEqual(["milk", 0]);
});

test("how long somebody really steams is remembered, also over two goes", () => {
  act(() => drink.become("flatWhite"));
  brew(1);
  run(1, "steam", 9);
  run(2, "steam", 11);
  expect(drink.stage).toBe("done");
  expect(kitchen.milks.now.all[0]?.stops).toEqual([20 / 30]);
});

/** A flat white's shot, with its cup still under the spout. */
function dripping() {
  act(() => drink.become("flatWhite"));
  station.change({ shots: { isCupLifted: false } });
  brew(1);
}

test("the milk opens when the cup is lifted, and stays when it comes back", () => {
  dripping();
  // The machine already knows, because somebody may steam first.
  expect([drink.stage, drink.waitsFor, steamFor()]).toEqual(["dripping", "milk", 35]);
  station.change({ shots: { isCupLifted: true } });
  expect(drink.stage).toBe("milk");
  station.change({ shots: { isCupLifted: false } });
  expect(drink.stage).toBe("milk");
});

test("the milk also opens with a tap, with steam, and without a scale", () => {
  dripping();
  act(() => drink.open("setup"));
  expect(drink.looksAt).toBe("setup");
  act(() => drink.open("brew"));
  expect([drink.stage, drink.looksAt]).toEqual(["dripping", undefined]);
  act(() => drink.open("milk"));
  expect(drink.stage).toBe("milk");
  brew(2);
  expect(drink.stage).toBe("dripping");
  run(1, "steam", 2, "running");
  expect(drink.stage).toBe("steaming");
  run(1, "steam", 4);
  // Only a purge, but they're at the milk.
  expect(drink.stage).toBe("milk");
  brew(3);
  expect(drink.stage).toBe("dripping");
  station.change({ scale: undefined });
  expect(drink.stage).toBe("milk");
  station.change({ scale: {} });
  expect(drink.stage).toBe("milk");
});

test("only milk waits for the cup, and not the milk of a shot that was taken as it was", () => {
  station.change({ shots: { isCupLifted: false } });
  brew(1);
  expect(drink.stage).toBe("done");
  act(() => drink.become("latte"));
  act(() => drink.useSpareShot());
  expect(drink.stage).toBe("milk");
  act(() => drink.become("americano"));
  brew(2);
  expect(drink.stage).toBe("water");
  act(() => drink.become("latte"));
  brew(3, 20);
  expect(drink.stage).toBe("stoppedEarly");
  act(() => drink.accept());
  expect(drink.stage).toBe("milk");
});

/** A tap on Espresso, as the guard sees it. Whether it's stopped. */
function tapEspresso(): boolean {
  const isMistake = station.commands.stopsMistakes.mock.calls.at(-1)![0]();
  station.change({ guard: { stopped: isMistake ? "mistake" : undefined } });
  say({ type: "espresso", phase: "preparing" });
  return isMistake;
}
function waitForMilk() {
  act(() => drink.become("flatWhite"));
  station.change({ scale: { readings: { weight: 36 } }, shots: { isCupLifted: false } });
  brew(1);
}
function onScale(weight: number) {
  station.change({ scale: { readings: { weight } }, ...(weight < 0 ? { shots: { isCupLifted: true } } : {}) });
  act(() => vi.advanceTimersByTime(2_000));
}

test("an espresso with nothing waiting is never a mistake, and neither is one with only its cup lifted from a drink without milk", () => {
  expect(tapEspresso()).toBe(false);
  brew(1);
  expect(tapEspresso()).toBe(false);
});

test.for([
  ["finishedShot", []],
  ["nothing", [-150]],
  ["pitcher", [-150, 162, 292]],
] as const)("while the milk waits, it's a mistake with this under the spout: %s", ([underSpout, weights]) => {
  waitForMilk();
  for (const weight of weights) onScale(weight);
  const before = drink.stage;
  expect(tapEspresso()).toBe(true);
  act(() => {});
  expect(drink.mistake).toEqual({ underSpout, waitsForTap: false });
  expect([drink.stage, drink.shot?.number]).toEqual([before, 1]);
  say(READY);
  act(() => drink.backToMilk());
  expect([drink.mistake, drink.waitsFor, drink.shot?.number]).toEqual([undefined, "milk", 1]);
  // And the next one could be a mistake again.
  expect(tapEspresso()).toBe(true);
});

test("also for somebody who doesn't weigh their milk", () => {
  act(() => kitchen.steamOptions.change((now) => ({ ...now, weighsMilk: false })));
  waitForMilk();
  onScale(-150);
  onScale(50);
  expect(tapEspresso()).toBe(false);
});

test("with another cup there, or without a scale, it's the next drink", () => {
  waitForMilk();
  onScale(-150);
  onScale(50);
  expect(tapEspresso()).toBe(false);
  expect([drink.stage, drink.shot]).toEqual(["pouring", undefined]);
  say(READY);
  waitForMilk();
  station.change({ scale: undefined });
  expect(tapEspresso()).toBe(false);
});

test.for([true, false])("one more tap is meant, also without Brew it: %s", (isAsked) => {
  waitForMilk();
  onScale(-150);
  expect(tapEspresso()).toBe(true);
  say(READY);
  if (isAsked) act(() => drink.brewAnyway());
  expect(drink.mistake?.waitsForTap).toBe(isAsked);
  expect(tapEspresso()).toBe(false);
  expect([drink.stage, drink.mistake]).toEqual(["pouring", undefined]);
});

test("whoever goes on to steam has answered", () => {
  waitForMilk();
  onScale(-150);
  tapEspresso();
  say(READY);
  act(() => {});
  expect(drink.mistake).toBeDefined();
  station.change({ runs: { latest: { what: "steam", number: 1, phase: "running", seconds: 1 } as Run } });
  expect(drink.mistake).toBeUndefined();
});
