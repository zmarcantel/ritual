import { expect, test } from "@playwright/test";
import { DEVIATIONS } from "../mock/faults/deviations.ts";
import { connectSimulatedDevices } from "./decaid.ts";
import { problemWith, SIGHTINGS } from "./deviations.ts";

test.beforeAll(connectSimulatedDevices);

test("every deviation that a simulated device shows is checked", () => {
  const simulated = DEVIATIONS.filter(({ recheck }) => recheck.type === "simulated");
  expect(new Set(SIGHTINGS.map(({ deviation }) => deviation))).toEqual(new Set(simulated));
});

for (const sighting of SIGHTINGS.filter(({ withoutDevices }) => !withoutDevices)) {
  test(`Decaid still deviates: ${sighting.name}`, async () => {
    expect(problemWith(sighting, await sighting.look())).toBeUndefined();
  });
}
