import { expect, test } from "@playwright/test";
import { ask } from "./decaid.ts";
import { problemWith, SIGHTINGS } from "./deviations.ts";

test("there are no devices yet", async () => {
  expect(await ask("GET", "/devices")).toEqual([]);
});

for (const sighting of SIGHTINGS.filter(({ withoutDevices }) => withoutDevices)) {
  test(`Decaid still deviates: ${sighting.name}`, async () => {
    expect(problemWith(sighting, await sighting.look())).toBeUndefined();
  });
}
