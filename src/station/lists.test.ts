// What the Station makes of Decaid's lists of sensors and grinder records. How it asks for them is in station-timing.test.ts.

import { flush } from "solid-js";
import { expect, test, vi } from "vitest";
import type { Transport } from "../decaid/transport.ts";
import { createGrinderRecords } from "./grinder.ts";
import { createSensors } from "./sensors.ts";

/** Decaid, which gives `list` for every question. */
function decaidWith(list: unknown) {
  const closed: unknown[] = [];
  const decaid = { list, closed };
  const transport = {
    request: async () => ({ type: "ok", body: decaid.list }),
    subscribe: (_: string, __: unknown, { params }: { params: { id: string } }) => ({
      send: () => true,
      close: () => closed.push(params.id),
    }),
    close: vi.fn<() => void>(),
  };
  return { decaid, transport: transport as unknown as Transport };
}
const sensor = (id: string, unit?: string, key = "temperature") => ({
  id,
  info: { name: id, vendor: "Someone", data: [{ key, type: "number", unit }] },
});

test("only what measures a temperature in Celsius is a thermometer", async () => {
  const { transport } = decaidWith([
    sensor("a", "°C"),
    sensor("b", "Celsius"),
    sensor("c", "°F"),
    sensor("d"),
    sensor("e", "°C", "humidity"),
  ]);
  const sensors = createSensors(transport);
  await sensors.ask();
  flush();
  expect(sensors.all.filter(({ thermometer }) => thermometer).map(({ id }) => id)).toEqual(["a", "b"]);
});

test("a sensor that's gone isn't listened to any more", async () => {
  const { decaid, transport } = decaidWith([sensor("a"), sensor("b")]);
  const sensors = createSensors(transport);
  await sensors.ask();
  decaid.list = [sensor("b")];
  await sensors.ask();
  expect(decaid.closed).toEqual(["a"]);
  sensors.forget();
  expect(decaid.closed).toEqual(["a", "b"]);
});

test("what isn't a sensor is left out, and what isn't a list changes nothing", async () => {
  const { decaid, transport } = decaidWith([null, "a", { id: "a" }, { id: 1, info: {} }, { id: "b", info: {} }]);
  const sensors = createSensors(transport);
  await sensors.ask();
  flush();
  // It says nothing about itself, so its id has to do for a name.
  expect(sensors.all).toMatchObject([{ id: "b", name: "b", kind: { type: "other" }, thermometer: undefined }]);
  decaid.list = { error: "busy" };
  await sensors.ask();
  flush();
  expect(sensors.all).toHaveLength(1);
});

test("the same records again don't count as a change", async () => {
  const { decaid, transport } = decaidWith([{ id: "one", model: "Niche Zero" }]);
  const records = createGrinderRecords(transport);
  await records.ask();
  flush();
  const before = records.all;
  await records.ask();
  flush();
  expect(records.all).toBe(before);
  decaid.list = [{ id: "one", model: "Niche Duo" }];
  await records.ask();
  flush();
  expect(records.all).toEqual([{ id: "one", brand: undefined, model: "Niche Duo" }]);
  decaid.list = [{ id: "one", model: "Niche Duo", extras: { ritual: { brand: "Niche" } } }];
  await records.ask();
  flush();
  expect(records.all).toEqual([{ id: "one", brand: "Niche", model: "Duo" }]);
  decaid.list = [{ id: "one", model: "Fellow Duo", extras: { ritual: { brand: "Fellow" } } }];
  await records.ask();
  flush();
  expect(records.all).toEqual([{ id: "one", brand: "Fellow", model: "Duo" }]);
});

test.for([
  ["Ritual's own", "Mahlkönig X54", { ritual: { brand: "Mahlkönig" } }, "Mahlkönig", "X54"],
  ["one with a model of two words", "Fellow Ode Gen 2", { ritual: { brand: "Fellow" } }, "Fellow", "Ode Gen 2"],
  ["one from elsewhere", "Niche Zero", null, undefined, "Niche Zero"],
  ["one with another skin's extras", "Niche Zero", { brand: "Niche" }, undefined, "Niche Zero"],
  ["one whose model was changed since", "Eureka Mignon", { ritual: { brand: "Niche" } }, undefined, "Eureka Mignon"],
  ["one that only starts the same", "Nichelle Zero", { ritual: { brand: "Niche" } }, undefined, "Nichelle Zero"],
  ["one with nothing after the brand", "Niche ", { ritual: { brand: "Niche" } }, undefined, "Niche "],
  ["one with something odd", "Niche Zero", { ritual: { brand: 5 } }, undefined, "Niche Zero"],
  ["one with nothing of ours", "Niche Zero", { ritual: null }, undefined, "Niche Zero"],
] as const)("the brand of a grinder record: %s", async ([, whole, extras, brand, model]) => {
  const { transport } = decaidWith([{ id: "one", model: whole, extras }]);
  const records = createGrinderRecords(transport);
  await records.ask();
  flush();
  expect(records.all).toEqual([{ id: "one", brand, model }]);
});
