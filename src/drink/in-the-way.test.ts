import { expect, test } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { inTheWayOf, type Obstacle } from "./in-the-way.ts";

type Change = Parameters<typeof createFakeStation>[0];
const HEATING = { state: { type: "heating" }, groupTemperature: 86, targetGroupTemperature: 93 } as const;

test.for<[string, Change, Obstacle["type"] | undefined]>([
  ["all is well", {}, undefined],
  ["there's no machine", { machine: undefined }, "noMachine"],
  ["it has gone quiet", { machine: { readings: undefined } }, "noMachine"],
  ["it has a problem", { machine: { readings: { state: { type: "error", reason: "x" } } } }, "machineError"],
  ["it needs water", { machine: { readings: { state: { type: "needsWater" } } } }, "tankEmpty"],
  [
    "it sleeps, without a scale",
    { machine: { readings: { state: { type: "sleeping" } } }, scale: undefined },
    "asleep",
  ],
  ["it descales", { machine: { readings: { state: { type: "busy", task: "descaling" } } } }, "busy"],
  ["there's no scale", { scale: undefined }, "noScale"],
  ["the scale is quiet", { scale: { readings: undefined } }, "noScale"],
  ["there's no scale, and it doesn't have to", { scale: undefined, safety: { isOn: false } }, undefined],
  ["the last drops still fall", { guard: { isLastShotSettling: true } }, "settling"],
  ["it's cold", { machine: { readings: HEATING } }, "heating"],
  ["it's cold and there's no scale", { machine: { readings: HEATING }, scale: undefined }, "noScale"],
])("before an espresso, when %s", ([, change, expected]) => {
  expect(inTheWayOf("espresso", createFakeStation(change))?.type).toBe(expected);
});

test("a flush needs no scale, and doesn't wait for drops", () => {
  const station = createFakeStation({ scale: undefined, guard: { isLastShotSettling: true } });
  expect(inTheWayOf("flush", station)).toBeUndefined();
});
