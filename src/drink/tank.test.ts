import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { DrinkKind } from "../kitchen/drinks.ts";
import { createKitchen, type Kitchen } from "../kitchen/kitchen.ts";
import { grams } from "../kitchen/units.ts";
import type { Shot } from "../station/shots.ts";
import { createPlainSteam } from "./adjusted.ts";
import { createDrink, type Drink } from "./drink.ts";
import { createHotWater } from "./hot-water.ts";
import { createShelf } from "./shelf.ts";
import { createSteeping } from "./steeping.ts";
import { createTank, type Tank } from "./tank.ts";

let station: FakeStation;
let kitchen: Kitchen;
let drink: Drink;
let tank: Tank;
let dispose: () => void;
/** An espresso of 18g and 36g takes 5.4mm. Steam takes 0.1mm for each ml, and so does hot water. */
const KNOWN = {
  espresso: { mm: 1, size: 10, times: 3 },
  steam: { mm: 1, size: 10, times: 3 },
  hotWater: { mm: 1, size: 10, times: 3 },
};
function begin(waterUse: object = KNOWN) {
  station = createFakeStation({ store: { all: { waterUse } } });
  createRoot((end) => {
    dispose = end;
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    const steam = createPlainSteam(kitchen);
    const hotWater = createHotWater(
      station,
      kitchen,
      createSteeping(() => {}),
    );
    tank = createTank(station, kitchen, createShelf(station, kitchen, drink), drink, steam, hotWater);
  });
  flush();
}
beforeEach(() => begin());
afterEach(() => dispose());
const level = (level: number) => station.change({ machine: { water: { level } } });
function make(kind: DrinkKind) {
  drink.become(kind);
  flush();
}

test("there's enough as long as the drink doesn't end below the limit", () => {
  level(10.4);
  expect(tank.shortage).toBeUndefined();
  level(10.3);
  expect(tank.shortage).toEqual({ what: "Espresso", needs: expect.closeTo(5.4) });
});

test("the milk counts too, and after the shot nothing else does", () => {
  make("flatWhite");
  const milk = drink.milk.time * 0.08;
  level(5 + 5.4 + milk - 0.1);
  expect(tank.shortage).toEqual({ what: "Flat White", needs: expect.closeTo(5.4 + milk) });
  const shot = { number: 1, phase: "over", weight: 36, seconds: 28, targetYield: 36, samples: [] } as unknown as Shot;
  station.change({ shots: { latest: shot } });
  expect(drink.waitsFor).toBe("milk");
  expect(tank.shortage).toBeUndefined();
  level(5 + milk - 0.1);
  expect(tank.shortage).toEqual({ what: "Flat White", needs: expect.closeTo(milk) });
});

test("a drink with a part that nobody has measured yet is never held back", () => {
  dispose();
  begin({ espresso: KNOWN.espresso });
  make("americano");
  level(5.1);
  expect(tank.shortage).toBeUndefined();
  make("espresso");
  expect(tank.shortage).toBeDefined();
});

test("nothing is short while the machine runs, and a refill kit fills by itself", () => {
  level(6);
  station.change({ machine: { readings: { state: { type: "steam", phase: "pouring" } } } });
  expect(tank.shortage).toBeUndefined();
  station.change({ machine: { readings: { state: { type: "ready" } }, info: { hasRefillKit: true } } });
  expect(tank.shortage).toBeUndefined();
  expect(tank.isLow).toBe(false);
});

test("steam and hot water by themselves have their own amounts, and cleaning is never held back", () => {
  level(5.5);
  expect(tank.shortageFor("steam")?.what).toBe("pitcher");
  expect(tank.shortageFor("hotWater")?.what).toBe("mug");
  expect(tank.shortageFor("cleaning")).toBeUndefined();
  expect(tank.shortageFor("flush")).toBeUndefined();
});

test("the warning is never below the limit", () => {
  level(11);
  expect(tank.isLow).toBe(false);
  station.change({ machine: { water: { refillLevel: 12, level: 12.4 } } });
  expect(tank.warnAt).toBe(12);
  expect(tank.isLow).toBe(true);
});

test("the settings say what any drink takes, and with what", () => {
  const { mm, ...made } = tank.ofDrink("flatWhite");
  expect(made).toEqual({
    dose: 18,
    targetYield: 36,
    milk: { grams: grams(130), seconds: expect.any(Number) },
    added: undefined,
  });
  expect(mm).toBeGreaterThan(5.4);
  expect(tank.ofDrink("lungo").targetYield).toBe(54);
  expect(tank.ofDrink("americano")).toMatchObject({ added: 150, milk: undefined, mm: expect.closeTo(5.4 + 15) });
});
