// What the next espresso is made with, against the mock's Decaid.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { SavedProfile } from "./profiles.ts";
import { createStation, type Station } from "./station.ts";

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
  await reach(mock, () => station.machine?.recipe);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const workflow = () => decaid.workflow.service.state.current;
const temperatures = () => workflow().profile.steps.map((step) => step.temperature);
const done = { type: "done" };

test("dose, yield and grind can be changed, each without the others", async () => {
  expect(station.machine?.recipe).toEqual({ dose: 18, targetYield: 36, grind: undefined, temperature: 90 });
  expect(await station.machine?.changeRecipe({ dose: 19.5, grind: "2.4" })).toEqual(done);
  expect(station.machine?.recipe).toEqual({ dose: 19.5, targetYield: 36, grind: "2.4", temperature: 90 });
  expect(await station.machine?.changeRecipe({ targetYield: 39 })).toEqual(done);
  expect(workflow().context).toMatchObject({ targetDoseWeight: 19.5, targetYield: 39, grinderSetting: "2.4" });
});

test("another temperature moves every step by as much, and keeps the rest of the profile", async () => {
  await station.profiles.ask();
  await station.profiles.use(find("Lever / Light").id);
  expect(temperatures()).toEqual([94, 94, 92]);
  const before = workflow().profile;
  expect(await station.machine?.changeRecipe({ temperature: 92.5 })).toEqual(done);
  expect(temperatures()).toEqual([92.5, 92.5, 90.5]);
  expect(station.machine?.recipe?.temperature).toBe(92.5);
  expect({ ...workflow().profile, steps: [] }).toEqual({ ...before, steps: [] });
});

function find(title: string): SavedProfile {
  const found = station.profiles.all?.find((profile) => profile.title === title);
  if (!found) throw new Error(`There's no profile ${title}.`);
  return found;
}

test("only profiles for an espresso are listed, by name, with the folder that's in the title", async () => {
  expect(station.profiles.all).toBeUndefined();
  await station.profiles.ask();
  const names = station.profiles.all?.map(({ folder, name }) => [folder, name]);
  expect(names).toEqual([
    ["Bloom", "Long rest"],
    [undefined, "Flat nine"],
    ["Lever", "Dark"],
    ["Lever", "Light"],
    [undefined, "Simple"],
    [undefined, "Slow and sweet"],
  ]);
  expect(find("Lever / Light")).toMatchObject({
    author: "Ritual",
    temperature: 94,
    targetYield: 40,
    steps: [
      { controls: "pressure", target: 3, isGradual: false, seconds: 12 },
      { controls: "pressure", target: 9, isGradual: true, seconds: 4 },
      { controls: "pressure", target: 4, isGradual: true, seconds: 24 },
    ],
  });
  expect(find("Slow and sweet")).toMatchObject({ notes: undefined, targetYield: undefined });
});

test("one that's chosen is what the machine brews with, and as much as it says", async () => {
  await station.profiles.ask();
  expect(await station.profiles.use(find("Lever / Dark").id)).toEqual(done);
  expect(decaid.machine.service.state.profile.title).toBe("Lever / Dark");
  expect(station.machine?.profile?.title).toBe("Lever / Dark");
  expect(station.machine?.recipe).toMatchObject({ dose: 18, targetYield: 32, temperature: 86 });
  // This one is for any amount.
  await station.profiles.use(find("Slow and sweet").id);
  expect(station.machine?.recipe?.targetYield).toBe(32);
});
