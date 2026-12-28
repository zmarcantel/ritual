// Steam, hot water and flushes, and what Ritual keeps in Decaid, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { grams, seconds } from "../../test/mock/server/units.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { createStation, type Station } from "./station.ts";
import { createStore } from "./store.ts";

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
  await reach(mock, () => station.machine?.settings !== undefined && station.scale?.readings !== undefined);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const latest = () => station.runs.latest;
const over = () => reach(mock, () => latest()?.phase === "over");

test("steam is timed from when it really comes out, and not while it purges", async () => {
  await station.machine!.changeSettings({ steam: { seconds: 5 } });
  decaid.machine.service.tapGroupHead("steam");
  await reach(mock, () => latest()?.phase === "preparing");
  await reach(mock, () => latest()?.phase === "running");
  await reach(mock, () => latest()?.phase === "ending");
  // Its time ran out, so it waits.
  mock.advance(seconds(20));
  expect(station.machine!.readings!.state).toEqual({ type: "steam", phase: "waitsForStop" });
  decaid.machine.service.tapGroupHead("steam");
  await over();
  expect(latest()).toMatchObject({ number: 1, what: "steam", weight: undefined });
  expect(latest()!.seconds).toBeCloseTo(5, 0);
});

test("hot water is weighed from when Decaid has zeroed the mug", async () => {
  decaid.scale.service.state.load = grams(312);
  await reach(mock, () => station.scale!.readings!.weight === 312);
  await station.machine!.changeSettings({ hotWater: { volume: 200, flow: 8, seconds: 60 } });
  decaid.machine.service.tapGroupHead("hotWater");
  await reach(mock, () => latest()?.phase === "running");
  expect(latest()!.weight ?? 0).toBeLessThan(5);
  await over();
  expect(latest()!.weight).toBeGreaterThan(185);
  expect(latest()!.weight).toBeLessThan(210);
});

test("without a scale, there's still the machine's own count", async () => {
  decaid.scale.service.state.connected = false;
  await reach(mock, () => station.scale === undefined);
  await station.machine!.changeSettings({ hotWater: { volume: 100, flow: 8, seconds: 60 } });
  decaid.machine.service.tapGroupHead("hotWater");
  await over();
  expect(latest()!.weight).toBeUndefined();
  expect(latest()!.volume).toBeGreaterThan(90);
  expect(latest()!.volume).toBeLessThan(110);
});

test("more than the machine can count is never asked for", async () => {
  await station.machine!.changeSettings({ hotWater: { volume: 475 } });
  expect(decaid.workflow.service.state.current.hotWaterData.volume).toBe(255);
  expect(decaid.machine.service.state.shotSettings.targetHotWaterVolume).toBe(255);
});

test("settings change by themselves, and the rest stays", async () => {
  const { hotWater, flush } = station.machine!.settings!;
  expect(await station.machine!.changeSettings({ steam: { temperature: 160.4, flow: 1.2 } })).toEqual({ type: "done" });
  expect(station.machine!.settings).toEqual({
    steam: { temperature: 160, flow: 1.2, seconds: 50 },
    hotWater,
    flush,
  });
  await station.machine!.changeSettings({ flush: { seconds: 4 } });
  decaid.machine.service.tapGroupHead("flush");
  await over();
  expect(latest()).toMatchObject({ what: "flush" });
  expect(latest()!.seconds).toBeCloseTo(4, 0);
});

test("what Ritual keeps is asked for again after the connection was lost, because another tablet may change it", async () => {
  await reach(mock, () => station.store.all !== undefined);
  expect(station.store.all).toEqual({});
  expect(await station.store.keep("mugs", { chosen: "short" })).toEqual({ type: "done" });
  decaid.store.service.state.kept.ritual!.milks = { chosen: "oat" };
  const again = createStore(transport);
  again.ask();
  await reach(mock, () => again.all !== undefined);
  expect(again.all).toEqual({ mugs: { chosen: "short" }, milks: { chosen: "oat" } });
  decaid.store.service.state.kept.ritual!.milks = { chosen: "whole" };
  again.forget();
  again.ask();
  await reach(mock, () => JSON.stringify(again.all?.milks) === '{"chosen":"whole"}');
  again.forget();
});

test("a cleaning is a run, and not a shot", async () => {
  await station.profiles.ask();
  await reach(mock, () => station.profiles.forCleaning !== undefined);
  const titles = station.profiles.forCleaning!.map(({ title }) => title);
  expect(titles).toContain("Cleaning/Forward Flush x5");
  expect(station.profiles.all!.some(({ title }) => titles.includes(title))).toBe(false);
  const { recipe } = station.machine!;
  const before = { ...recipe };
  const { loaded } = station.machine!;
  const id = station.profiles.forCleaning!.find(({ title }) => title === "Cleaning/Forward Flush x5")!.id;
  expect(await station.profiles.use(id)).toEqual({ type: "done" });
  // What's on the scale must not stop it, and what it's like isn't the recipe.
  expect(decaid.workflow.service.state.current.context.targetYield).toBe(0);
  await reach(mock, () => station.machine!.profile?.isForDrinking === false);
  expect(station.machine!.recipe).toEqual(before);
  expect(await station.machine!.changeRecipe({ temperature: 91 })).toMatchObject({ type: "refused" });

  decaid.machine.service.tapGroupHead("espresso");
  await over();
  expect(latest()).toMatchObject({ what: "cleaning", furthestStep: 8 });
  expect(latest()!.seconds).toBeCloseTo(45, 0);
  expect(latest()!.secondsAtStep).toBeCloseTo(5, 0);
  expect(station.shots.latest).toBeUndefined();
  expect(await station.machine!.load(loaded!)).toEqual({ type: "done" });
  await reach(mock, () => station.machine!.profile?.isForDrinking === true);
  expect(decaid.workflow.service.state.current.context.targetYield).toBe(before.targetYield);
});
