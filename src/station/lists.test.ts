// What the Station makes of Decaid's lists of sensors and grinder records. How it asks for them is in station-timing.test.ts.

import { flush } from "solid-js";
import { expect, test, vi } from "vitest";
import type { Transport } from "../decaid/transport.ts";
import { createGrinderRecords, type GrinderRecord } from "./grinder.ts";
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
  expect(records.all).toMatchObject([{ id: "one", brand: undefined, model: "Niche Duo" }]);

  // Each of these differs from the one before in a single thing.
  const saved = (model: string, brand: string, ourModel: string) => [
    { id: "one", model, settingSmallStep: 0.1, extras: { ritual: { version: 1, brand, model: ourModel } } },
  ];
  decaid.list = saved("Niche Duo", "Niche", "Duo");
  await records.ask();
  flush();
  expect(records.all).toMatchObject([{ brand: "Niche", model: "Duo", changedElsewhere: undefined }]);
  decaid.list = saved("Fellow Duo", "Niche", "Duo");
  await records.ask();
  flush();
  expect(records.all).toMatchObject([{ brand: "Niche", model: "Duo", changedElsewhere: { model: "Fellow Duo" } }]);
  decaid.list = saved("Fellow Duo", "Mazzer", "Duo");
  await records.ask();
  flush();
  expect(records.all).toMatchObject([{ brand: "Mazzer", model: "Duo", changedElsewhere: { model: "Fellow Duo" } }]);
  decaid.list = saved("Fellow Duo", "Fellow", "Duo");
  await records.ask();
  flush();
  expect(records.all).toMatchObject([{ brand: "Fellow", model: "Duo", changedElsewhere: undefined }]);
});

test.for<[string, { model: string; extras: unknown }, Pick<GrinderRecord, "brand" | "model" | "changedElsewhere">]>([
  [
    "Ritual's own",
    { model: "Fellow Ode Gen 2", extras: { ritual: { version: 1, brand: "Fellow", model: "Ode Gen 2" } } },
    { brand: "Fellow", model: "Ode Gen 2", changedElsewhere: undefined },
  ],
  [
    "Ritual's own, without a brand",
    { model: "Zero", extras: { ritual: { version: 1, model: "Zero" } } },
    { brand: undefined, model: "Zero", changedElsewhere: undefined },
  ],
  [
    "Ritual's own, changed by something else since",
    { model: "Eureka Mignon", extras: { ritual: { version: 1, brand: "Niche", model: "Zero" } } },
    { brand: "Niche", model: "Zero", changedElsewhere: { model: "Eureka Mignon" } },
  ],
  ...[
    null,
    {},
    { brand: "Niche" },
    { ritual: null },
    { ritual: { version: 1, model: 5 } },
    { ritual: { version: 2, brand: "Niche", model: "Zero" } },
  ].map(
    (
      extras,
    ): [string, { model: string; extras: unknown }, Pick<GrinderRecord, "brand" | "model" | "changedElsewhere">] => [
      `one with ${JSON.stringify(extras)}, which isn't ours`,
      { model: "Niche Zero", extras },
      { brand: undefined, model: "Niche Zero", changedElsewhere: undefined },
    ],
  ),
])("a grinder record: %s", async ([, record, expected]) => {
  const { transport } = decaidWith([{ id: "one", settingSmallStep: 0.1, ...record }]);
  const records = createGrinderRecords(transport);
  await records.ask();
  flush();
  expect(records.all).toMatchObject([{ id: "one", ...expected }]);
});
