// Writing Decaid's records of grinders, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aGrinder, aSetOfBurrs } from "../../test/grinders.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { CoffeeId } from "./coffees.ts";
import { burrsText, toDecaid, withDecaid, type GrinderRecord, type RitualGrinder } from "./grinder.ts";
import { createStation, type Station } from "./station.ts";

const SSP = aSetOfBurrs("ssp", { name: "SSP", size: 64, shape: "flat" });
const STOCK = aSetOfBurrs("stock", { size: 64, shape: "flat" });
const {
  id: _,
  changedElsewhere: __,
  ...DF64
}: GrinderRecord = aGrinder("x", "64", {
  brand: "DF",
  nickname: "Dark Roasts",
  burrs: [STOCK, SSP],
  burrsIn: SSP.id,
  step: 1,
  catchCup: "Blind shaker",
});

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
let station: Station;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  decaid.settings.service.state.gatewayMode = "tracking";
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  await reach(mock, () => station.machine?.recipe !== undefined);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const records = () => decaid.grinder.service.state.records;

test("a grinder comes back whole, and other skins can read it", async () => {
  const added = await station.grinder.add(DF64);
  expect(added).toMatchObject({ type: "added" });
  await reach(mock, () => station.grinder.records.length === 1);
  expect(station.grinder.records).toMatchObject([{ ...DF64, changedElsewhere: undefined }]);
  expect([...records().values()]).toMatchObject([
    { model: "DF 64", burrs: "SSP", burrSize: 64, burrType: "flat", settingSmallStep: 1 },
  ]);
});

test("a change clears what's gone, and leaves other skins' extras alone", async () => {
  decaid.grinder.service.addRecord("one", "Niche Zero", { burrs: "Stock", burrSize: 63, extras: { theirs: 1 } });
  const plain: RitualGrinder = aGrinder("one", "Zero", { brand: "Niche" });
  expect(await station.grinder.change(aGrinder("one", "").id, plain)).toEqual({ type: "done" });
  const saved = records().get("one");
  expect(saved).toMatchObject({
    model: "Niche Zero",
    extras: { theirs: 1, ritual: { brand: "Niche", model: "Zero" } },
  });
  expect(saved).not.toHaveProperty("burrs");
  expect(saved).not.toHaveProperty("burrSize");
});

test("one that's removed is only put away", async () => {
  const added = await station.grinder.add(DF64);
  if (added.type !== "added") throw new Error("It wasn't added.");
  await reach(mock, () => station.grinder.records.length === 1);
  await station.grinder.remove(added.id);
  await reach(mock, () => station.grinder.records.length === 0);
  await station.grinder.restore(added.id);
  await reach(mock, () => station.grinder.records.length === 1);
  expect(station.grinder.records[0]?.id).toBe(added.id);
});

test("the grinder goes with every shot, beside the coffee, and can be taken out", async () => {
  const now = () => decaid.workflow.service.state.current.context;
  const coffee = { id: "c" as CoffeeId, name: "Huila", roaster: "Northside", bagId: "b" };
  await station.machine!.brewWith({ coffee });
  await station.machine!.brewWith({ grinder: { id: "g", name: "DF 64", burrs: "64mm flat", burrsId: "stock" } });
  expect(now()).toMatchObject({
    coffeeName: "Huila",
    grinderId: "g",
    grinderModel: "DF 64",
    grinderBurrs: "64mm flat",
    extras: { ritual: { coffeeId: "c", burrsId: "stock" } },
  });
  await station.machine!.changeRecipe({ grind: "24" });
  expect(now().grinderSetting).toBe("24");
  await station.machine!.changeRecipe({ grind: null });
  expect(now().grinderSetting).toBeUndefined();
  await station.machine!.brewWith({ grinder: null });
  expect(now().grinderModel).toBeUndefined();
  expect(now().coffeeName).toBe("Huila");
});

test("what somebody picks of Decaid's goes into Ritual's own grinder", () => {
  expect(withDecaid(DF64, { model: "DF 83" })).toMatchObject({ brand: "DF", model: "83" });
  expect(withDecaid(DF64, { model: "Eureka Mignon" })).toMatchObject({ brand: undefined, model: "Eureka Mignon" });
  const changed = withDecaid(DF64, { burrs: null, burrSize: 83, burrType: "Conical", settingSmallStep: 0.5 });
  // Only the ones that are in it.
  expect(changed.burrs).toEqual([STOCK, { id: "ssp", name: undefined, size: 83, shape: "conical" }]);
  expect(changed.step).toBe(0.5);
  expect(withDecaid(DF64, toDecaid(DF64))).toEqual(DF64);
});

test("burrs in words", () => {
  expect(burrsText(SSP)).toBe("SSP, 64mm flat");
  expect(burrsText(STOCK)).toBe("64mm flat");
  expect(burrsText(aSetOfBurrs("x"))).toBe("");
});
