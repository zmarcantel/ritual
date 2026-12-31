// Every shot that Decaid saved, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { reach, reachOnPage, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { CoffeeId } from "./coffees.ts";
import { EARLIER_AT_ONCE } from "./earlier.ts";
import type { NotedDrink, ShotId } from "./saved-shot.ts";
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
  await reach(mock, () => station.machine?.settings !== undefined);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const FLAT_WHITE: NotedDrink = {
  kind: "flatWhite",
  name: "Flat White",
  like: "flatWhite",
  style: { id: "strong", name: "Strong" },
  milk: { id: "whole", name: "Whole", density: 1.03, inDrink: 130, poured: 160, seconds: 30 },
  water: undefined,
};
function add(id: string, minutes: number, context: object, annotations: object = {}) {
  const timestamp = new Date(Date.UTC(2026, 0, 1, 12) + minutes * 60_000).toISOString();
  decaid.history.service.add({ id, timestamp, workflow: { context }, annotations });
}
/** It's sent a moment later, on Ritual's clock. */
async function note(...what: Parameters<Station["history"]["note"]>) {
  let isSaved = false;
  void station.history.note(...what).then(() => (isSaved = true));
  await vi.advanceTimersByTimeAsync(0);
  await reachOnPage(mock, () => isSaved);
}
const list = () => station.history.earlier.list;
const ids = () => list()?.shots.map(({ id }) => id);

test("they come a few at a time, the latest first, and each only once", async () => {
  const all = Array.from({ length: EARLIER_AT_ONCE + 5 }, (_, index) => `shot ${index}`);
  all.forEach((id, index) => add(id, -index, { coffeeName: "Huila" }));
  await station.history.earlier.ask();
  await reach(mock, () => list() !== undefined);
  expect(ids()).toEqual(all.slice(0, EARLIER_AT_ONCE));
  expect(list()?.hasMore).toBe(true);
  // This moves all the others on by one, so the last one comes again.
  add("new", 1, { coffeeName: "Huila" });
  await station.history.earlier.askMore();
  await reach(mock, () => list()?.hasMore === false);
  expect(ids()).toEqual(all);
});

test("only one coffee's, by its bags and by its name, without a gap between the two", async () => {
  const bean = decaid.coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  const [bag] = decaid.coffees.service.state.batches.keys();
  // Those with a bag reach further back than the first answer, and those without are all older than that.
  const withBag = Array.from({ length: EARLIER_AT_ONCE + 2 }, (_, index) => `bag ${index}`);
  withBag.forEach((id, index) => add(id, -index, { beanBatchId: bag }));
  add("by name", -500, { coffeeName: "Huila", coffeeRoaster: "Northside" });
  add("another", -1, { coffeeName: "Huila", coffeeRoaster: "Northside", extras: { ritual: { coffeeId: "other" } } });
  await station.history.earlier.ask({ id: bean.id as CoffeeId, name: "Huila", roaster: "Northside", older: [] });
  await reach(mock, () => list() !== undefined);
  expect(ids()).toEqual(withBag.slice(0, EARLIER_AT_ONCE));
  await station.history.earlier.askMore();
  await reach(mock, () => list()?.hasMore === false);
  expect(ids()).toEqual([...withBag, "by name"]);
});

test("what drink it was is noted with the shot, and what it doesn't have any more is gone", async () => {
  add("a", 0, { coffeeName: "Huila" });
  const id = "a" as ShotId;
  await note(id, { drink: FLAT_WHITE });
  await station.history.earlier.ask();
  await reach(mock, () => list() !== undefined);
  expect(list()?.shots[0]?.drink).toEqual(FLAT_WHITE);
  const americano: NotedDrink = {
    ...FLAT_WHITE,
    kind: "americano",
    name: "Americano",
    like: "americano",
    style: undefined,
    milk: undefined,
    water: { amount: 120, temperature: 85 },
  };
  await note(id, { drink: americano });
  await station.history.earlier.ask();
  await reach(mock, () => list()?.shots[0]?.drink?.kind === "americano");
  expect(list()?.shots[0]?.drink).toEqual(americano);
});

test("one from another skin has no drink, and nor does one with a note that nobody can read", async () => {
  add("theirs", 1, { coffeeName: "Huila", coffeeRoaster: "Northside" });
  add("broken", 0, {}, { extras: { ritual: { drink: { kind: 3 } } } });
  await station.history.earlier.ask();
  await reach(mock, () => list() !== undefined);
  expect(list()?.shots).toMatchObject([
    { id: "theirs", coffee: { name: "Huila", roaster: "Northside" }, drink: undefined },
    { id: "broken", coffee: undefined, drink: undefined },
  ]);
});

test("stars for one of them count at once, and leave its tastes alone", async () => {
  add("a", 0, {}, { enjoyment: 4, extras: { ritual: { tastes: ["sour"] } } });
  await station.history.earlier.ask();
  await reach(mock, () => list() !== undefined);
  await note("a" as ShotId, { stars: 5 });
  expect(list()?.shots[0]?.rating).toEqual({ stars: 5, tastes: ["sour"], notes: "" });
});

test("a shot's chart is only while its water ran", async () => {
  add("a", 0, {}, { actualYield: 36 });
  await station.history.earlier.askCourse("a" as ShotId);
  await reach(mock, () => station.history.earlier.course !== undefined);
  const { id, samples } = station.history.earlier.course!;
  expect(id).toBe("a");
  expect(samples[0]).toMatchObject({ seconds: 0, weight: 0 });
  expect(samples[samples.length - 1]).toMatchObject({ seconds: 29.75, weight: 36 });
});
