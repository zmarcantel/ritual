import { expect, expectTypeOf, test } from "vitest";
import type { DeviceId, GrinderId, ScaleId, SensorId } from "./devices.ts";
import { toSensorKind, type SensorKind } from "./sensor-kind.ts";

const kindOf = (id: string, name?: string, vendor?: string) => toSensorKind(id as SensorId, { name, vendor });

// Names, vendors and ids as in the source of Decaid v0.9.5.
test.for<[string, string, string, SensorKind]>([
  ["D9:11:0B:E6:9F:86-milkprobe", "Bengle Milk Probe", "DecentEspresso", { type: "bengle-milk-probe" }],
  ["D9:11:0B:E6:9F:87", "Decent Temp", "Decent Espresso", { type: "decent-temp" }],
  ["D9:11:0B:E6:9F:88", "DiFluid R2", "DiFluid", { type: "difluid-r2" }],
  ["mockSensorBasket", "SensorBasket", "DecentEspresso", { type: "sensor-basket" }],
  ["/dev/ttyACM0", "Debug Port", "Decent Espresso", { type: "debug-port" }],
  ["mockDebugPort", "DebugPort", "DecentEspresso", { type: "debug-port" }],
  ["usb-2e8a-a-1234-if02", "Bengle EBus Tap", "Decent Espresso", { type: "bengle-ebus-tap" }],
  ["plugin:room:air:1", "Room", "Someone", { type: "plugin", name: "Room", vendor: "Someone" }],
  [
    "D9:11:0B:E6:9F:89",
    "Decent pH",
    "Decent Espresso",
    { type: "other", name: "Decent pH", vendor: "Decent Espresso" },
  ],
])("%s, %s by %s", ([id, name, vendor, expected]) => {
  expect(kindOf(id, name, vendor)).toEqual(expected);
});

test("a plugin that copies a built-in sensor is still a plugin", () => {
  const label = { name: "Bengle Milk Probe", vendor: "DecentEspresso" };
  expect(kindOf("plugin:copy:probe:1", label.name, label.vendor)).toEqual({ type: "plugin", ...label });
});

test("a name or a vendor alone isn't enough", () => {
  expect(kindOf("one", "Decent Temp", "Someone")).toEqual({ type: "other", name: "Decent Temp", vendor: "Someone" });
  // Of two built-in sensors.
  expect(kindOf("one", "Debug Port", "DecentEspresso")).toMatchObject({ type: "other" });
});

test("a sensor that says nothing about itself is unknown", () => {
  expect(kindOf("one")).toEqual({ type: "other", name: "", vendor: "" });
});

test("a switch that misses a kind doesn't compile", () => {
  const isForDevelopers = (kind: SensorKind): boolean => {
    switch (kind.type) {
      case "debug-port":
      case "bengle-ebus-tap":
        return true;
      case "bengle-milk-probe":
      case "decent-temp":
      case "difluid-r2":
      case "sensor-basket":
      case "plugin":
      case "other":
        return false;
    }
  };
  // @ts-expect-error The same without `other`, so it may return nothing.
  const missesOne = (kind: SensorKind): boolean => {
    switch (kind.type) {
      case "debug-port":
      case "bengle-ebus-tap":
        return true;
      case "bengle-milk-probe":
      case "decent-temp":
      case "difluid-r2":
      case "sensor-basket":
      case "plugin":
        return false;
    }
  };
  const unknown = kindOf("one");
  expect(isForDevelopers(unknown)).toBe(false);
  expect(missesOne(unknown)).toBeUndefined();
});

test("an id can't be written by hand, or used for another type of device", () => {
  expectTypeOf<string>().not.toExtend<SensorId>();
  expectTypeOf<ScaleId>().not.toExtend<SensorId>();
  expectTypeOf<GrinderId>().not.toExtend<SensorId>();
  expectTypeOf<DeviceId>().not.toExtend<SensorId>();
  expectTypeOf<SensorId>().toExtend<DeviceId>();
});
