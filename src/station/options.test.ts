// What somebody can set in Decaid, the machine and the plugins, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reach, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { seconds } from "../../test/mock/server/units.ts";
import { play } from "../../test/mock/scenarios.ts";
import type { Simulation } from "../../test/mock/simulate.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { Options } from "./options.ts";
import type { Plugin, PluginId } from "./plugins.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
let station: Station;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = play(mock, "normalShot");
  decaid.settings.service.state.gatewayMode = "tracking";
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
async function open(): Promise<void> {
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  await reach(mock, () => station.machine?.extras && station.machine.recipe && station.scale?.readings);
}
const done = { type: "done" };
const state = () => station.machine?.readings?.state.type;

test("everything that can be set is read, and Decaid has what's changed", async () => {
  await open();
  const other: Options = {
    scaleAsleep: "displayOff",
    keepsZero: true,
    shotAhead: 0.8,
    waterAhead: 0.5,
    weighsWater: false,
    charging: "balanced",
    pausesAtNight: true,
    bedtime: 23 * 60 + 30,
    morning: 6 * 60,
    dimsWhenLow: false,
    updatesItself: false,
  };
  const names = Object.keys(other) as (keyof Options)[];
  expect(names.filter((name) => station.options.now[name] === undefined)).toEqual([]);
  expect(names.filter((name) => station.options.now[name] === other[name])).toEqual([]);
  expect(await whileMoving(mock, station.options.change(other))).toEqual(done);
  expect(station.options.now).toEqual(other);
  const { others, state } = decaid.settings.service;
  expect(others).toMatchObject({ chargingMode: "balanced", nightModeSleepTime: 23 * 60 + 30 });
  expect(state).toMatchObject({ blockTareDuringShot: true, weightFlowMultiplier: 0.8 });
});

test("how full the tablet is, where Decaid can tell", async () => {
  decaid.settings.service.battery = { percent: 64, isCharging: false };
  await open();
  expect(station.options.battery).toEqual({ percent: 64, isCharging: false });
  decaid.settings.service.battery = null;
  await whileMoving(mock, station.options.change({ dimsWhenLow: true }));
  expect(station.options.battery).toBeUndefined();
});

test("a higher predictive stop stops a shot earlier", async () => {
  await open();
  const shoot = async (shotAhead: number) => {
    await whileMoving(mock, station.options.change({ shotAhead }));
    decaid.scale.service.tare();
    decaid.machine.service.tapGroupHead("espresso");
    await reach(mock, () => state() === "espresso" && station.shots.latest?.phase !== "over");
    await reach(mock, () => station.shots.latest?.phase === "over");
    return station.shots.latest!.weight!;
  };
  const late = await shoot(0);
  const early = await shoot(3);
  expect(early).toBeLessThan(late - 2);
});

test("nothing zeroes the scale during a shot if somebody wants that, and right after one it waits for the last drops", async () => {
  await open();
  await whileMoving(mock, station.options.change({ keepsZero: true }));
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.shots.latest?.phase === "pouring");
  expect((await whileMoving(mock, station.scale!.tare())).type).toBe("refused");
  await reach(mock, () => station.guard.isLastShotSettling);
  expect(await whileMoving(mock, station.scale!.tare())).toEqual(done);
  expect(station.guard.isLastShotSettling).toBe(false);
});

test("a refill kit counts if it's found, unless somebody says otherwise", async () => {
  await open();
  const machine = station.machine!;
  expect(machine.extras).toEqual({ refillKit: "auto", steamPurge: "atOnce" });
  expect(machine.hasRefillKit).toBe(false);
  expect(await whileMoving(mock, machine.changeExtras({ refillKit: "on" }))).toEqual(done);
  expect(machine.hasRefillKit).toBe(true);
  decaid.machine.service.refillKit = true;
  expect(await whileMoving(mock, machine.changeExtras({ refillKit: "off" }))).toEqual(done);
  expect(machine.hasRefillKit).toBe(false);
  expect(decaid.machine.service.state.refillKitSetting).toBe(0);
});

test("with a second tap, the wand isn't purged by the first", async () => {
  await open();
  expect(await whileMoving(mock, station.machine!.changeExtras({ steamPurge: "secondTap" }))).toEqual(done);
  decaid.machine.service.tapGroupHead("steam");
  const phase = () => {
    const now = station.machine?.readings?.state;
    return now && "phase" in now ? now.phase : undefined;
  };
  await reach(mock, () => phase() === "pouring");
  decaid.machine.service.tapGroupHead("steam");
  await reach(mock, () => phase() === "waitsForStop");
  mock.advance(seconds(5));
  await reach(mock, () => phase() === "waitsForStop");
  decaid.machine.service.tapGroupHead("steam");
  await reach(mock, () => phase() === "ending");
  await reach(mock, () => state() === "ready");
});

test("newer firmware, when Decaid knows of any", async () => {
  await open();
  expect(station.machine?.update).toBeUndefined();
  station.close();
  transport.close();
  decaid.machine.service.state.newFirmware = { version: "1360", notes: "Better steam." };
  await open();
  await reach(mock, () => station.machine?.update);
  expect(station.machine?.update).toEqual({ version: "1360", notes: "Better steam." });
});

test("plugins say what can be set in them, and start and stop", async () => {
  await open();
  expect(station.plugins.all).toBeUndefined();
  await station.plugins.ask();
  await reach(mock, () => station.plugins.all);
  const find = (name: string): Plugin => station.plugins.all!.find((plugin) => plugin.name === name)!;
  expect(station.plugins.all!.map(({ name }) => name)).toEqual([
    "Auto Flow Calibration",
    "Streamline/DYE2",
    "Time To Ready",
    "Visualizer upload",
  ]);
  expect(find("Visualizer upload").settings.map(({ key, type }) => [key, type])).toEqual([
    ["Username", "text"],
    ["Password", "secret"],
    ["AutoUpload", "switch"],
    ["LengthThreshold", "number"],
  ]);
  const { id, isOn } = find("Time To Ready");
  expect(isOn).toBe(false);
  expect(await whileMoving(mock, station.plugins.turn(id, true))).toEqual(done);
  expect(find("Time To Ready").isOn).toBe(true);
  expect(await whileMoving(mock, station.plugins.turn(id, false))).toEqual(done);
});

test("a password goes to the plugin, and never comes back", async () => {
  await open();
  const id = "visualizer.reaplugin" as PluginId;
  expect(await station.plugins.values(id)).toEqual({});
  expect(await station.plugins.change(id, { Username: "me", Password: "secret", LengthThreshold: 8 })).toEqual(done);
  expect(await station.plugins.values(id)).toEqual({ Username: "me", Password: true, LengthThreshold: 8 });
  expect(await station.plugins.change(id, { Username: null })).toEqual(done);
  expect(await station.plugins.values(id)).toEqual({ Password: true, LengthThreshold: 8 });
});
