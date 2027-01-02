// Coffees and bags, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { LOOKS } from "../../test/bag-looks.ts";
import { readLook } from "./bag-look.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { BagId, CoffeeId } from "./coffees.ts";
import type { ShotId } from "./history.ts";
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
  await reach(mock, () => station.coffees.all !== undefined && station.machine?.settings !== undefined);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const NOON = new Date(2026, 11, 14, 12).getTime();
async function add(name: string): Promise<CoffeeId> {
  const added = await station.coffees.add({ name, roaster: "Northside" });
  if (added.type !== "added") throw new Error(added.type);
  return added.id;
}

test("a coffee is added with what's known about it, and so is its bag", async () => {
  const beans = { country: "Kenya", processing: "Washed", variety: ["SL28", "SL34"], notes: "Lime" };
  const added = await station.coffees.add({ roaster: "Harbor", name: "Kieni", ...beans });
  if (added.type !== "added") throw new Error(added.type);
  await station.coffees.addBag(added.id, { size: 250, roastLevel: "Light" });
  await reach(mock, () => station.coffees.all![0]!.bags.length === 1);
  expect(station.coffees.all).toMatchObject([{ name: "Kieni", ...beans, bags: [{ size: 250, roastLevel: "Light" }] }]);
});

test("a coffee and its bags are Decaid's own records", async () => {
  const id = await add("Huila");
  await add("Decaf");
  const bag = await station.coffees.addBag(id, { size: 250, roastedAt: NOON });
  await reach(mock, () => station.coffees.all![0]!.bags.length === 1);
  expect(station.coffees.all).toMatchObject([
    { id, name: "Huila", roaster: "Northside", bags: [{ size: 250, left: 250, roastedAt: NOON }] },
    { name: "Decaf", bags: [] },
  ]);
  if (bag.type !== "added") throw new Error(bag.type);
  await station.coffees.changeBag(bag.id, { left: 162, roastedAt: null });
  await reach(mock, () => station.coffees.all![0]!.bags[0]!.left === 162);
  expect(station.coffees.all![0]!.bags[0]!.roastedAt).toBeUndefined();
  await station.coffees.changeBag(bag.id, { isFinished: true });
  await reach(mock, () => station.coffees.all![0]!.bags.length === 0);
  // How it's roasted is still known.
  expect(station.coffees.all![0]!.finished).toMatchObject({ id: bag.id, left: 162 });
  await station.coffees.remove(id);
  await reach(mock, () => station.coffees.all!.length === 1);
  expect(decaid.coffees.service.state.beans.get(id)).toMatchObject({ archived: true });
  await station.coffees.restore(id);
  await reach(mock, () => station.coffees.all!.length === 2);
});

test.for([
  ["DYE2 counts", true, {}, 144],
  ["DYE2 is there, but was told not to", true, { decrementBatchWeight: false }, 126],
  ["DYE2 is off", false, {}, 126],
] as const)("when %s, Ritual only takes the dose if nobody else does", async ([, isLoaded, settings, left]) => {
  decaid.plugins.service.state.dye2 = { isLoaded, settings };
  decaid.coffees.service.add({ roaster: "Harbor", name: "Kieni" }, { weight: 250, weightRemaining: 144 });
  await station.coffees.ask();
  await reach(mock, () => station.coffees.all?.length === 1);
  const bag = station.coffees.all![0]!.bags[0]!.id;
  expect(await station.coffees.takeFrom(bag, 18, "shot-1" as ShotId)).toEqual({ type: "done" });
  expect(decaid.coffees.service.state.batches.get(bag)?.weightRemaining).toBe(left);
});

test("a shot's dose comes off once, whoever takes it, and other skins' extras stay", async () => {
  decaid.plugins.service.state.dye2.isLoaded = false;
  const { id } = decaid.coffees.service.add(
    { roaster: "Harbor", name: "Kieni" },
    { weight: 250, weightRemaining: 144.1, extras: { theirs: { a: 1 } } },
  );
  await station.coffees.ask();
  await reach(mock, () => station.coffees.all?.[0]?.id === id);
  const bag = station.coffees.all![0]!.bags[0]!.id;
  expect(await station.coffees.takeFrom(bag, 18.1, "shot-1" as ShotId)).toEqual({ type: "done" });
  expect(await station.coffees.takeFrom(bag, 18.1, "shot-1" as ShotId)).toEqual({ type: "done" });
  expect(decaid.coffees.service.state.batches.get(bag)).toMatchObject({
    weightRemaining: 126,
    extras: { theirs: { a: 1 }, ritual: { version: 1, lastShot: "shot-1" } },
  });
  await station.coffees.takeFrom(bag, 200, "shot-2" as ShotId);
  expect(decaid.coffees.service.state.batches.get(bag)?.weightRemaining).toBe(0);
  expect(await station.coffees.takeFrom("gone" as BagId, 18, "shot-3" as ShotId)).toMatchObject({ type: "refused" });
});

test("nothing comes off a bag if nobody said how much is in it", async () => {
  decaid.plugins.service.state.dye2.isLoaded = false;
  const { id } = decaid.coffees.service.add({ roaster: "Harbor", name: "Kieni" }, {});
  await station.coffees.ask();
  await reach(mock, () => station.coffees.all?.[0]?.id === id);
  const bag = station.coffees.all![0]!.bags[0]!;
  expect(bag.left).toBeUndefined();
  const before = structuredClone(decaid.coffees.service.state.batches.get(bag.id));
  expect(await station.coffees.takeFrom(bag.id, 18, "shot-1" as ShotId)).toEqual({ type: "done" });
  expect(decaid.coffees.service.state.batches.get(bag.id)).toEqual(before);
});

test("how much is left in a bag can be taken away again", async () => {
  const id = await add("Huila");
  const bag = await station.coffees.addBag(id, { size: 250 });
  if (bag.type !== "added") throw new Error(bag.type);
  await reach(mock, () => station.coffees.all![0]!.bags[0]?.left === 250);
  expect(await station.coffees.changeBag(bag.id, { left: null })).toEqual({ type: "done" });
  expect(decaid.coffees.service.state.batches.get(bag.id)?.weightRemaining ?? null).toBeNull();
  await reach(mock, () => station.coffees.all![0]!.bags[0]!.left === undefined);
  expect(station.coffees.all![0]!.bags[0]).toMatchObject({ size: 250 });
});

test("a roast date is a day, however somebody else wrote it", async () => {
  const bean = { roaster: "Harbor", name: "Kieni" };
  decaid.coffees.service.add(
    bean,
    { roastDate: "2026-12-14T00:00:00.000Z" },
    { roastDate: new Date(2026, 11, 14, 6).toISOString() },
  );
  await station.coffees.ask();
  await reach(mock, () => station.coffees.all?.length === 1);
  expect(station.coffees.all![0]!.bags.map(({ roastedAt }) => roastedAt)).toEqual([NOON, NOON]);
});

test("the coffee goes with every shot, and stays out of other skins' extras", async () => {
  const { context } = decaid.workflow.service.state.current;
  context.extras = { theirs: 1 };
  await station.machine!.brewWith({ coffee: { id: "c", name: "Huila", roaster: "Northside", bagId: "b" } });
  const now = () => decaid.workflow.service.state.current.context;
  expect(now()).toMatchObject({
    beanBatchId: "b",
    coffeeName: "Huila",
    coffeeRoaster: "Northside",
    extras: { theirs: 1, ritual: { coffeeId: "c" } },
  });
  await station.machine!.brewWith({ coffee: null });
  expect(now().beanBatchId).toBeUndefined();
  expect(now().coffeeName).toBeUndefined();
});

test("what's known about the beans can be written, and taken away again", async () => {
  const id = await add("Huila");
  const about = { country: "Colombia", region: "Huila", processing: "Washed", variety: ["Caturra", "Castillo"] };
  await station.coffees.change(id, { ...about, notes: "Cherry\nCocoa" });
  await reach(mock, () => station.coffees.all![0]!.region === "Huila");
  expect(station.coffees.all![0]).toMatchObject({ ...about, notes: "Cherry\nCocoa" });
  await station.coffees.change(id, { variety: null, notes: null });
  await reach(mock, () => station.coffees.all![0]!.notes === undefined);
  expect(station.coffees.all![0]).toMatchObject({ ...about, variety: [] });

  const bag = await station.coffees.addBag(id, { size: 250 });
  if (bag.type !== "added") throw new Error(bag.type);
  await station.coffees.changeBag(bag.id, { roastLevel: "medium-light" });
  await reach(mock, () => station.coffees.all![0]!.bags[0]?.roastLevel === "medium-light");
  expect(station.coffees.all![0]!.bags[0]).toMatchObject({ size: 250 });
});

test("what its bag looks like is kept with the coffee, beside what others keep there", async () => {
  const look = readLook(LOOKS.sticker)!;
  const theirs = { other: { color: "red" } };
  const { id } = decaid.coffees.service.add({ roaster: "Harbor", name: "Kieni", extras: theirs });
  await station.coffees.ask();
  await reach(mock, () => station.coffees.all?.length === 1);
  expect(station.coffees.all![0]!.look).toBeUndefined();
  expect(await station.coffees.changeLook(id as CoffeeId, look)).toEqual({ type: "done" });
  await reach(mock, () => station.coffees.all![0]!.look !== undefined);
  expect(station.coffees.all![0]!.look).toEqual(look);
  expect(decaid.coffees.service.state.beans.get(id)!.extras).toMatchObject(theirs);
  // Another change leaves it there.
  await station.coffees.change(id as CoffeeId, { name: "Kieni AA" });
  await reach(mock, () => station.coffees.all![0]!.name === "Kieni AA");
  expect(station.coffees.all![0]!.look).toEqual(look);
  expect(await station.coffees.changeLook("gone" as CoffeeId, look)).toMatchObject({ type: "refused" });
});

test("a picture is removed from one coffee or from all, and what others keep there stays", async () => {
  const look = readLook(LOOKS.sticker);
  const theirs = { other: { color: "red" } };
  const extras = { ...theirs, ritual: { version: 1, look, more: 7 } };
  const add = (name: string) => decaid.coffees.service.add({ roaster: "Harbor", name, extras }).id as CoffeeId;
  const [first, , last] = [add("Kieni"), add("Gedeb"), add("Huila")];
  await station.coffees.remove(last);
  await reach(mock, () => station.coffees.all?.length === 2 && station.coffees.removed.length === 1);
  const withLook = () => [...station.coffees.all!, ...station.coffees.removed].filter((each) => each.look).length;
  expect(withLook()).toBe(3);
  expect(await station.coffees.changeLook(first, undefined)).toEqual({ type: "done" });
  await reach(mock, () => withLook() === 2);
  expect(await station.coffees.removeLooks()).toEqual({ type: "done" });
  await reach(mock, () => withLook() === 0);
  for (const { extras: now } of decaid.coffees.service.state.beans.values())
    expect(now).toEqual({ ...theirs, ritual: { version: 1, more: 7 } });
});
