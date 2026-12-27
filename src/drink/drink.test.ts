import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { MachineState } from "../station/machine-state.ts";
import type { Shot } from "../station/shots.ts";
import { createDrink, ENOUGH, type Drink } from "./drink.ts";

const RECIPE = { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 };
const POURING = { type: "espresso", phase: "pouring" } as const;
const READY = { type: "ready" } as const;

let station: FakeStation;
let drink: Drink;
let dispose: () => void;
beforeEach(() => {
  station = createFakeStation();
  drink = createRoot((end) => {
    dispose = end;
    return createDrink(station);
  });
  flush();
});
afterEach(() => dispose());

function shot(number: number, phase: Shot["phase"], weight = 36): Shot {
  return { number, phase, weight, seconds: 28, recipe: RECIPE, targetYield: 36, samples: [] };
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
