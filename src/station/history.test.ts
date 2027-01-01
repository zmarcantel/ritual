import { flush } from "solid-js";
// The shots that Decaid saved, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { reach, reachOnPage, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { CoffeeId } from "./coffees.ts";
import { KEEP_NOTE_AFTER_MS, LATELY_MS, TRY_NOTE_AGAIN_MS, type ShotId } from "./history.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
let station: Station;
const COFFEE = { id: "huila" as CoffeeId, name: "Huila", roaster: "Northside", older: [] };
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
const context = (more: object = {}) => ({ coffeeName: "Huila", coffeeRoaster: "Northside", ...more });
function add(id: string, minutes: number, about: object, annotations: object = {}) {
  const timestamp = new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();
  decaid.history.service.add({ id, timestamp, workflow: { context: about }, annotations });
}
const ids = () => station.history.of[COFFEE.id]?.map(({ id }) => id);
/** Lets Ritual's clock run, and its requests be answered. */
async function wait(ms: number, isTrue: () => boolean) {
  await vi.advanceTimersByTimeAsync(ms);
  await reachOnPage(mock, isTrue);
}

test("a coffee's shots are found by its bags and its name, but not another coffee's with that name", async () => {
  const bean = decaid.coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  const [bag] = decaid.coffees.service.state.batches.keys();
  add("by bag", 1, { beanBatchId: bag, coffeeName: "An older name" });
  add("by name", 2, context());
  add("ours", 3, context({ extras: { ritual: { coffeeId: bean.id } } }));
  add("another", 4, context({ extras: { ritual: { coffeeId: "another" } } }));
  add("no coffee", 5, {});
  const coffee = { ...COFFEE, id: bean.id as CoffeeId };
  await station.history.ask(coffee);
  await reach(mock, () => station.history.of[coffee.id] !== undefined);
  expect(station.history.of[coffee.id]?.map(({ id }) => id)).toEqual(["ours", "by name", "by bag"]);
});

test("a coffee's last shots come with their profiles, the latest first", async () => {
  const { profile } = decaid.workflow.service.state.current;
  const timestamp = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();
  const workflow = { context: context({ targetDoseWeight: 20, targetYield: 45, grinderSetting: "3.1" }), profile };
  decaid.history.service.add({ id: "before", timestamp: timestamp(1), workflow, annotations: {} });
  decaid.history.service.add({ id: "last", timestamp: timestamp(2), workflow, annotations: {} });
  const shots = await station.history.askLatest(COFFEE);
  expect(shots?.map(({ id }) => id)).toEqual(["last", "before"]);
  expect(shots?.[0]).toMatchObject({
    recipe: { dose: 20, targetYield: 45, grind: "3.1" },
    profile: { title: profile?.title },
  });
  // It isn't shown anywhere by that.
  expect(ids()).toBeUndefined();
});

test("a coffee's shots are also found by what it was called before", async () => {
  add("before", 1, context({ coffeeName: "Hulia", coffeeRoaster: "Northside Co." }));
  add("now", 2, context());
  add("another", 3, context({ coffeeName: "Kieni" }));
  await station.history.ask({ ...COFFEE, older: [{ name: "Hulia", roaster: "Northside Co." }] });
  await reach(mock, () => ids() !== undefined);
  expect(ids()).toEqual(["now", "before"]);
});

test("a note about the coffee that another app left behind doesn't count, and a renamed coffee keeps its shots", async () => {
  const [huila, kieni] = ["Huila", "Kieni"].map((name) =>
    decaid.coffees.service.add({ roaster: "Northside", name }, { weight: 250 }),
  );
  const [bag] = decaid.coffees.service.state.batches.keys();
  const ritual = { coffeeId: huila!.id, coffeeName: "Huila" };
  // Another app chose Kieni, and knows nothing about the note. This one left the bag too.
  add("switched", 1, context({ beanBatchId: bag, coffeeName: "Kieni", extras: { ritual } }));
  add("before the new name", 2, context({ extras: { ritual } }));
  const ask = async (id: string, name: string) => {
    const coffee = { id: id as CoffeeId, name, roaster: "Northside", older: [] };
    await station.history.ask(coffee);
    await reach(mock, () => station.history.of[coffee.id] !== undefined);
    return station.history.of[coffee.id]?.map((shot) => shot.id);
  };
  expect(await ask(kieni!.id, "Kieni")).toEqual(["switched"]);
  expect(await ask(huila!.id, "Huila")).toEqual(["before the new name"]);
});

test("a note about the burrs only counts for the grinder that it was written for", async () => {
  const grinder = { grinderModel: "Niche Zero", grinderBurrs: "63mm conical" };
  const ritual = { burrsId: "stock", ...grinder };
  add("ours", 1, context({ ...grinder, extras: { ritual } }));
  add("other grinder", 2, context({ ...grinder, grinderModel: "DF 64", extras: { ritual } }));
  add("older", 3, context({ ...grinder, extras: { ritual: { burrsId: "stock" } } }));
  await station.history.ask(COFFEE);
  await reach(mock, () => ids()?.length === 3);
  expect(station.history.of[COFFEE.id]?.map(({ grinder }) => grinder?.burrs)).toEqual(["stock", undefined, "stock"]);
});

test("a shot has what it was made with, and what was said about it", async () => {
  const about = context({ targetDoseWeight: 18, targetYield: 36, grinderSetting: "2.4" });
  const ritual = { seconds: 28.1, tastes: ["thin", "sour", "salty"] };
  add("a", 1, about, { actualYield: 36.3, enjoyment: 7, espressoNotes: "Cocoa", extras: { ritual } });
  add("b", 0, context(), { enjoyment: 0 });
  await station.history.ask(COFFEE);
  await reach(mock, () => ids()?.length === 2);
  expect(station.history.of[COFFEE.id]).toMatchObject([
    {
      weight: 36.3,
      seconds: 28.1,
      recipe: { dose: 18, targetYield: 36, grind: "2.4" },
      rating: { stars: 4, tastes: ["sour", "thin"], notes: "Cocoa" },
    },
    { weight: undefined, seconds: undefined, rating: { stars: undefined, tastes: [], notes: "" } },
  ]);
});

test("what's noted counts at once, is sent as one, and keeps what others wrote", async () => {
  add("a", 1, context(), { actualYield: 36, extras: { theirs: 1 } });
  await station.history.ask(COFFEE);
  await reach(mock, () => ids()?.length === 1);
  const id = "a" as ShotId;
  void station.history.note(id, { stars: 4 });
  void station.history.note(id, { tastes: ["sour"] });
  void station.history.note(id, { notes: "Co" });
  void station.history.note(id, { notes: "Cocoa" });
  void station.history.note(id, { weight: 36.8 });
  await reach(mock, () => station.history.of[COFFEE.id]![0]!.rating.notes === "Cocoa");
  expect(station.history.of[COFFEE.id]![0]!.rating).toEqual({ stars: 4, tastes: ["sour"], notes: "Cocoa" });
  const saved = () => decaid.history.service.state.shots.get("a")?.annotations;
  expect(saved()?.enjoyment).toBeUndefined();
  await wait(KEEP_NOTE_AFTER_MS, () => saved()?.enjoyment === 8);
  expect(saved()).toEqual({
    actualYield: 36.8,
    enjoyment: 8,
    espressoNotes: "Cocoa",
    extras: { theirs: 1, ritual: { version: 1, tastes: ["sour"] } },
  });
});

test("a note about a shot that Decaid is still saving is sent again", async () => {
  let isKept = false;
  const request = vi.spyOn(transport, "request");
  void station.history.note("late" as ShotId, { seconds: 28 }).then(() => (isKept = true));
  await vi.advanceTimersByTimeAsync(KEEP_NOTE_AFTER_MS);
  await reachOnPage(mock, () => request.mock.settledResults.length > 0);
  expect(isKept).toBe(false);
  add("late", 1, context());
  await wait(TRY_NOTE_AGAIN_MS, () => isKept);
  expect(decaid.history.service.state.shots.get("late")?.annotations?.extras).toEqual({
    ritual: { version: 1, seconds: 28 },
  });
});

test("how long a shot ran and what's tapped are sent at once, and what's typed a moment later", async () => {
  add("one", 0, context());
  const sent = vi.spyOn(transport, "request");
  const bodies = () => sent.mock.calls.filter(([route]) => route.startsWith("PUT")).map(([, now]) => now);
  void station.history.note("one" as ShotId, { seconds: 28 });
  await wait(0, () => bodies().length === 1);
  let isKept = false;
  void station.history.note("one" as ShotId, { stars: 4 }).then(() => (isKept = true));
  await wait(0, () => bodies().length === 2);
  await wait(0, () => isKept);
  void station.history.note("one" as ShotId, { notes: "Cocoa" });
  await vi.advanceTimersByTimeAsync(KEEP_NOTE_AFTER_MS - 1);
  expect(bodies()).toHaveLength(2);
  await wait(1, () => bodies().length === 3);
  expect(bodies()).toMatchObject([
    { body: { annotations: { extras: { ritual: { seconds: 28 } } } } },
    { body: { annotations: { enjoyment: 8 } } },
    { body: { annotations: { espressoNotes: "Cocoa" } } },
  ]);
});

test("what was brewed lately is asked page by page, and stops at the first shot that's older", async () => {
  const now = Date.UTC(2026, 0, 31);
  vi.spyOn(Date, "now").mockReturnValue(now);
  const save = (id: string, ago: number, about: object) =>
    decaid.history.service.add({
      id,
      timestamp: new Date(now - ago).toISOString(),
      workflow: { context: about },
      annotations: {},
    });
  for (let shot = 0; shot < 120; shot++) save(`theirs ${shot}`, shot * 1_000, context());
  save("ours", LATELY_MS - 60_000, context({ extras: { ritual: { coffeeId: "huila" } } }));
  save("no coffee", LATELY_MS - 50_000, {});
  save("old", LATELY_MS + 60_000, context());
  const request = vi.spyOn(transport, "request");
  await station.history.askBrewedLately();
  await reach(mock, () => station.history.brewedLately?.length === 121);
  expect(station.history.brewedLately?.at(-1)).toEqual({ id: "huila", name: "Huila", roaster: "Northside" });
  // One of Ritual's own comes first, and nothing is asked for it.
  station.history.addBrewed({ id: undefined, name: "Kieni", roaster: "Harbor" });
  flush();
  expect(station.history.brewedLately).toHaveLength(122);
  expect(station.history.brewedLately?.[0]).toEqual({ id: undefined, name: "Kieni", roaster: "Harbor" });
  expect(request.mock.calls.filter(([route]) => route === "GET /api/v1/shots")).toHaveLength(2);
});

test("all shots are asked page by page once, and then only what's new", async () => {
  const save = (id: string, minutes: number) => {
    const timestamp = new Date(Date.UTC(2026, 0, 1, 12, minutes)).toISOString();
    decaid.history.service.add({ id, timestamp, workflow: { context: context() }, annotations: {} });
  };
  for (let shot = 0; shot < 230; shot++) save(`${shot}`, shot);
  const request = vi.spyOn(transport, "request");
  const pages = () => request.mock.calls.filter(([route]) => route === "GET /api/v1/shots").length;
  // Two that are shown at once share an answer.
  void station.history.askAll();
  await station.history.askAll();
  await reach(mock, () => station.history.all?.length === 230);
  expect(pages()).toBe(3);
  expect(station.history.all?.[0]).toMatchObject({ id: "0", coffee: { name: "Huila" } });
  save("new", 500);
  await station.history.askAll();
  await reach(mock, () => station.history.all?.length === 231);
  expect(pages()).toBe(4);
});
