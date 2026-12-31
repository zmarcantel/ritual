// Sleeping, waking, the screen and photos, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { reach, reachOnPage, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { millimeters, seconds } from "../../test/mock/server/units.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { AS_THE_TABLET_WANTS } from "./display.ts";
import { sleepsAt, WEEKDAYS, type WakeUpId } from "./rest.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
let station: Station;
const open = async () => {
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  await reach(mock, () => station.rest.wakeUps !== undefined && station.photos.all !== undefined);
};
const close = () => {
  station.close();
  transport.close();
};
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  decaid.settings.service.state.gatewayMode = "tracking";
  await open();
});
afterEach(async () => {
  close();
  await mock.close();
  vi.useRealTimers();
});
/** By the mock's clock. */
const inMinutes = (minutes: number) => {
  const then = new Date(new Date(mock.clock.timestamp).getTime() + minutes * 60_000);
  return then.getHours() * 60 + then.getMinutes();
};
const state = () => decaid.machine.service.status.state;

test("a wake-up time wakes a machine that can't do that itself, and keeps it on for as long as it says", async () => {
  decaid.presence.service.state.sleepsAfter = 10;
  const added = await station.rest.add({ at: inMinutes(5), days: WEEKDAYS, isOn: true, staysOnFor: 60 });
  expect(added.type).toBe("added");
  await whileMoving(mock, station.machine!.sleep());
  mock.advance(seconds(4 * 60));
  expect(state()).toBe("sleeping");
  mock.advance(seconds(2 * 60));
  expect(state()).not.toBe("sleeping");
  mock.advance(seconds(50 * 60));
  expect(state()).not.toBe("sleeping");
  // Decaid only starts to wait once the hour is over.
  mock.advance(seconds(25 * 60));
  expect(state()).toBe("sleeping");
});

test("wake-up times are Decaid's own", async () => {
  await station.rest.add({ at: 390, days: [1, 2, 3, 4, 5], isOn: true, staysOnFor: 60 });
  await station.rest.add({ at: 5, days: [7], isOn: true, staysOnFor: undefined });
  const known = () => station.rest.wakeUps ?? [];
  await reach(mock, () => known().length === 2);
  expect(decaid.presence.service.state.schedules).toMatchObject([
    { time: "06:30", daysOfWeek: [1, 2, 3, 4, 5], enabled: true, keepAwakeFor: 60 },
    { time: "00:05", daysOfWeek: [7], enabled: true },
  ]);
  // In the order of the day.
  expect(known().map(({ at }) => at)).toEqual([5, 390]);
  const { id } = known()[1]!;
  await station.rest.change(id, { isOn: false });
  await reach(mock, () => known()[1]?.isOn === false);
  // The rest is as it was.
  expect(known()[1]).toEqual({ id, at: 390, days: [1, 2, 3, 4, 5], isOn: false, staysOnFor: 60 });
  await station.rest.change(id, { staysOnFor: undefined });
  await reach(mock, () => known()[1]?.staysOnFor === undefined);
  await station.rest.remove(id);
  await reach(mock, () => known().length === 1);
  expect(await station.rest.remove("gone" as WakeUpId)).toMatchObject({ type: "refused" });
});

test("a schedule without days is for every day, as Decaid has it", async () => {
  decaid.presence.service.state.schedules.push({ id: "theirs", time: "07:00", daysOfWeek: [], enabled: true });
  close();
  await open();
  expect(station.rest.wakeUps).toMatchObject([{ id: "theirs", at: 420, days: WEEKDAYS }]);
});

test("the machine sleeps after as long as somebody says, and never if Decaid doesn't look", async () => {
  expect(station.rest.sleepsAfter).toBe(30);
  await station.rest.sleepAfter(10);
  await reach(mock, () => station.rest.sleepsAfter === 10);
  // A touch counts. Without it, this would be too long.
  mock.advance(seconds(8 * 60));
  station.rest.touched();
  const before = mock.clock.now;
  await reachOnPage(mock, () => decaid.presence.service.state.lastUse >= before);
  mock.advance(seconds(5 * 60));
  expect(state()).not.toBe("sleeping");
  mock.advance(seconds(6 * 60));
  expect(state()).toBe("sleeping");
  decaid.presence.service.state.isOn = false;
  close();
  await open();
  expect(station.rest.sleepsAfter).toBe(0);
  await station.rest.sleepAfter(20);
  expect(decaid.presence.service.state).toMatchObject({ isOn: true, sleepsAfter: 20 });
});

test("Ritual knows from when Decaid counts, without asking", async () => {
  const counted = () => station.rest.sleeps;
  await reach(mock, () => counted() !== undefined);
  const first = counted()!;
  expect(first.isAfterFilling).toBe(false);
  const machine = decaid.machine.service;
  const { waterLevel } = machine.state;
  machine.state.waterLevel = millimeters(1);
  await reach(mock, () => station.machine?.readings?.state.type === "needsWater");
  // Decaid's time goes on meanwhile.
  expect(counted()).toEqual(first);
  machine.state.waterLevel = waterLevel;
  await reach(mock, () => counted()?.isAfterFilling === true);
  station.rest.touched();
  await reach(mock, () => counted()?.isAfterFilling === false);
  await whileMoving(mock, station.machine!.sleep());
  await reach(mock, () => counted() === undefined);
});

test("a wake-up that keeps the machine on puts off its sleep, also past midnight", () => {
  const on = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();
  const wakeUp = { at: 390, days: WEEKDAYS, isOn: true, staysOnFor: 60 };
  expect(sleepsAt(on(30, 12), 30, [wakeUp])).toBe(on(30, 12, 30));
  // Decaid looks at 7:00, when it stays on, and at 7:30, when it no longer does.
  expect(sleepsAt(on(30, 6, 30), 30, [wakeUp])).toBe(on(30, 7, 30));
  expect(sleepsAt(on(30, 6, 30), 30, [{ ...wakeUp, isOn: false }])).toBe(on(30, 7));
  expect(sleepsAt(on(30, 23, 50), 30, [{ ...wakeUp, at: 23 * 60, staysOnFor: 120 }])).toBe(on(31, 1, 20));
});

test("Decaid changes the tablet's screen, and says what it was", async () => {
  const { state: screen } = decaid.display.service;
  expect(await station.display.brightness()).toBe(AS_THE_TABLET_WANTS);
  await station.display.setBrightness(40);
  expect(screen.brightness).toBe(40);
  expect(await station.display.brightness()).toBe(40);
  station.display.keepOn(true);
  await reachOnPage(mock, () => screen.isKeptOn);
  station.display.keepOn(false);
  await reachOnPage(mock, () => !screen.isKeptOn);
});

test("photos are still there after a restart, and nothing is left of one that's removed", async () => {
  const photo = (name: string) => ({
    large: `data:image/jpeg;base64,${name}`,
    small: `data:image/jpeg;base64,s${name}`,
  });
  const first = await station.photos.add(photo("one"));
  if (first.type !== "added") throw new Error(first.type);
  await station.photos.add(photo("two"));
  close();
  await open();
  expect(station.photos.all).toHaveLength(2);
  expect(await station.photos.read(first.id, "large")).toBe(photo("one").large);
  expect(await station.photos.read(first.id, "small")).toBe(photo("one").small);
  await station.photos.remove(first.id);
  await reach(mock, () => station.photos.all?.length === 1);
  const kept = decaid.store.service.state.kept["ritual-photos"]!;
  await reachOnPage(mock, () => Object.keys(kept).length === 2);
  expect(await station.photos.read(first.id, "large")).toBeUndefined();
});

test("the same picture isn't kept twice, also after a restart, until it's removed", async () => {
  const photo = (name: string) => ({
    large: `data:image/jpeg;base64,${name}`,
    small: `data:image/jpeg;base64,s${name}`,
  });
  const first = await station.photos.add(photo("one"));
  if (first.type !== "added") throw new Error(first.type);
  expect(await station.photos.add(photo("one"))).toEqual({ type: "alreadyHere", id: first.id });
  close();
  await open();
  expect(await station.photos.add(photo("one"))).toEqual({ type: "alreadyHere", id: first.id });
  expect(await station.photos.add(photo("two"))).toMatchObject({ type: "added" });
  expect(station.photos.all).toHaveLength(2);
  await station.photos.remove(first.id);
  await reach(mock, () => station.photos.all?.length === 1);
  expect(await station.photos.add(photo("one"))).toMatchObject({ type: "added" });
});

test("nothing but a picture gets into the page", async () => {
  const added = await station.photos.add({ large: "https://example.com/a.jpg", small: "" });
  if (added.type !== "added") throw new Error(added.type);
  expect(await station.photos.read(added.id, "large")).toBeUndefined();
});
