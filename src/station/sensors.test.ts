// Sensors and grinders, against the mock.

import { until } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { celsius, grams, millis } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
let transport: Transport;
let station: Station;

async function start(options?: Parameters<typeof MockDecaid.start>[0]) {
  mock = await MockDecaid.start(options);
  decaid = simulate(mock);
  decaid.settings.service.state.gatewayMode = "tracking";
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
}
beforeEach(async () => {
  stopRitualsClock();
  await start();
});
async function stop() {
  station.close();
  transport.close();
  await mock.close();
}
afterEach(async () => {
  await stop();
  vi.useRealTimers();
});
const open = () => (station = createStation(transport));
const sensor = (id: string) => station.sensors.find((each) => each.id === id);
/** Asks for the lists again, as Ritual does when it's back on screen. */
const comeBack = () => document.dispatchEvent(new Event("visibilitychange"));

test.for([
  ["as Decaid does it", {}],
  ["as in Decaid's spec", { deviations: [] }],
] as const)("a sensor has a kind and its last reading, %s", async ([, options]) => {
  open();
  await stop();
  await start(options);
  const basket = decaid.sensors.service.addBasket("basket");
  basket.temperature = celsius(93);
  basket.load = grams(18);
  open();
  const reading = await reach(mock, () => sensor("basket")?.lastReading);
  // What it couldn't measure isn't there.
  expect(reading).toEqual({ temperature: 93, weight: 18 });
  const found = sensor("basket")!;
  expect(found).toMatchObject({ name: "SensorBasket", kind: { type: "sensor-basket" } });
  expect(found.thermometer?.lastTemperature).toBe(93);

  basket.temperature = null;
  await reach(mock, () => found.lastReading?.temperature === undefined);
  expect(found.thermometer?.lastTemperature).toBeUndefined();
});

test("a sensor that comes or goes is noticed at once, and the others stay the same", async () => {
  decaid.sensors.service.addBasket("one");
  open();
  const one = await until(() => sensor("one"));
  decaid.sensors.service.addBasket("two");
  mock.advance(millis(100));
  await until(() => sensor("two"));
  expect(sensor("one")).toBe(one);

  decaid.sensors.service.state.baskets.delete("one");
  mock.advance(millis(100));
  await until(() => !sensor("one"));
  expect(station.sensors.map(({ id }) => id)).toEqual(["two"]);
});

test("a milk probe is found, although it isn't in the list of devices", async () => {
  open();
  await until(() => station.devices.length > 0);
  const probe = decaid.sensors.service.addMilkProbe("probe");
  probe.temperature = celsius(55);
  comeBack();
  await reach(mock, () => sensor("probe")?.thermometer?.lastTemperature === 55);
  expect(sensor("probe")?.kind).toEqual({ type: "bengle-milk-probe" });
  expect(station.devices.some(({ type }) => type === "sensor")).toBe(false);
});

test("a grinder that's connected says what it's doing", async () => {
  open();
  await until(() => station.connection.type === "ready");
  expect(station.grinder.connected).toBeUndefined();
  const grinder = decaid.grinder.service.connect("plugin:grinder:usb:1");
  mock.advance(millis(100));
  await until(() => station.grinder.connected?.state === "idle");
  expect(station.grinder.connected?.id).toBe("plugin:grinder:usb:1");

  grinder.state = "grinding";
  mock.advance(millis(100));
  await until(() => station.grinder.connected?.state === "grinding");

  decaid.grinder.service.state.connected = undefined;
  mock.advance(millis(100));
  await until(() => !station.grinder.connected);
});

test("the records of grinders are there without one that's connected, and are asked for again", async () => {
  decaid.grinder.service.addRecord("one", "Niche Zero");
  open();
  await until(() => station.grinder.records.length === 1);
  const before = station.grinder.records;
  expect(before).toEqual([{ id: "one", brand: undefined, model: "Niche Zero", changedElsewhere: undefined }]);
  expect(station.grinder.connected).toBeUndefined();

  decaid.grinder.service.addRecord("two", "DF64");
  comeBack();
  await until(() => station.grinder.records.length === 2);
  expect(station.grinder.records[1]).toEqual({
    id: "two",
    brand: undefined,
    model: "DF64",
    changedElsewhere: undefined,
  });
});

test("without a connection, or in the wrong mode, there are none", async () => {
  decaid.sensors.service.addBasket("basket");
  decaid.grinder.service.addRecord("one", "Niche Zero");
  decaid.grinder.service.connect("grinder");
  open();
  await until(() => sensor("basket") && station.grinder.connected && station.grinder.records.length === 1);
  decaid.settings.service.state.gatewayMode = "full";
  comeBack();
  await until(() => station.connection.type === "wrongMode");
  expect(station.sensors).toEqual([]);
  expect(station.grinder.connected).toBeUndefined();
  expect(station.grinder.records).toEqual([]);
});
