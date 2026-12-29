// @vitest-environment node

import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { MachineSnapshot, ShotStateEvent } from "../../../.decaid/websocket-schemas.ts";
import { listen, request } from "../server/client.ts";
import { DEFAULT_PROFILE, type MachineOptions } from "./machine.ts";
import { MockDecaid } from "../server/server.ts";
import type { GatewayMode } from "./shots.ts";
import { simulate } from "../simulate.ts";
import { celsius, grams, millimeters, millis, seconds } from "../server/units.ts";

const SNAPSHOT = "ws/v1/machine/snapshot";
const SHOT_STATE = "ws/v1/machine/shotState";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
/** As in Decaid's spec. What it really sends is in deviations.test.ts. */
async function start(options?: MachineOptions) {
  await mock.close();
  mock = await MockDecaid.start({ deviations: [] });
  decaid = simulate(mock, options);
}
beforeEach(async () => {
  mock = await MockDecaid.start({ deviations: [] });
  decaid = simulate(mock);
});
afterEach(() => mock.close());

const machine = () => decaid.machine.service;
const ask = (state: string) => request(mock, "PUT", `/api/v1/machine/state/${state}`);
const wantYield = (targetYield: number) => request(mock, "PUT", "/api/v1/workflow", { context: { targetYield } });
const statusOf = ({ state }: MachineSnapshot) => `${state?.state}/${state?.substate}`;
/** Leaves out whatever is the same as the one before it. */
const changes = <T>(all: T[]) => all.filter((each, index) => each !== all[index - 1]);

/** Makes a shot, and gives everything that was sent during it. */
async function shot(duration = seconds(60)) {
  const snapshots = await listen(mock, SNAPSHOT);
  const events = await listen(mock, SHOT_STATE);
  machine().tapGroupHead("espresso");
  mock.advance(duration);
  return {
    snapshots: (await snapshots.received()) as MachineSnapshot[],
    events: (await events.received()) as ShotStateEvent[],
  };
}
const decisions = (events: ShotStateEvent[]) =>
  events.flatMap(({ decision }) => (decision ? [`${decision.kind}/${decision.reason}`] : []));

describe.each(["DE1", "Bengle"] as const)("a shot on a %s", (model) => {
  test("goes through its phases, and stops at the target weight", async () => {
    await start({ model });
    const { snapshots, events } = await shot();
    expect(changes(snapshots.map(statusOf))).toEqual([
      "idle/idle",
      "espresso/preparingForShot",
      "espresso/preinfusion",
      "espresso/pouring",
      "espresso/pouringDone",
      "idle/idle",
    ]);
    expect(changes(events.map(({ state }) => state))).toEqual([
      "idle",
      "preheating",
      "pouring",
      "stopping",
      "finished",
      "idle",
    ]);
    // A Bengle stops by itself, and Decaid only sees that it did.
    const reason = model === "Bengle" ? "machineEnded" : "targetWeight";
    expect(decisions(events)).toEqual(["advance/profileAdvance", `stop/${reason}`]);
    expect(events.every((event) => event.machineHasAutonomousSAW === (model === "Bengle"))).toBe(true);
    expect(Math.abs(decaid.scale.service.weight - 36)).toBeLessThan(1);
  });

  test("looks like a shot", async () => {
    await start({ model });
    const { snapshots } = await shot();
    const brewing = snapshots.filter(({ state }) => state?.state === "espresso");
    expect(brewing.length / 10).toBeGreaterThan(20);
    expect(brewing.length / 10).toBeLessThan(35);
    const pressures = brewing.map(({ pressure = 0 }) => pressure);
    expect(Math.max(...pressures)).toBeGreaterThan(8.5);
    expect(Math.max(...pressures)).toBeLessThan(9.5);
    // One a tick while it's brewing.
    expect(brewing[1]).toMatchObject({ timestamp: "2026-01-01T08:00:00.200Z" });
  });
});

test("a finer grind flows slower", async () => {
  const usual = (await shot()).snapshots.length;
  await start();
  machine().state.puckResistance = 1.5;
  const finer = (await shot()).snapshots.length;
  expect(finer).toBeGreaterThan(usual);
});

test.each<GatewayMode>(["tracking", "disabled"])(
  "in gateway mode %s, Decaid stops a DE1's shot",
  async (gatewayMode) => {
    decaid.shots.service.state.gatewayMode = gatewayMode;
    await shot();
    expect(machine().status.state).toBe("idle");
  },
);

test("in gateway mode full, nothing stops a DE1's shot at the weight, and Decaid says nothing about it", async () => {
  decaid.shots.service.state.gatewayMode = "full";
  const { events } = await shot();
  expect(machine().status.state).toBe("espresso");
  expect(events.map(({ state }) => state)).toEqual(["idle"]);
});

test("in gateway mode full, a Bengle still stops itself", async () => {
  await start({ model: "Bengle" });
  decaid.shots.service.state.gatewayMode = "full";
  await shot();
  expect(machine().status.state).toBe("idle");
});

test("once the scale is lost, a shot no longer stops at the weight, even if it comes back", async () => {
  const { state } = decaid.scale.service;
  mock.clock.after(seconds(8), () => (state.connected = false));
  mock.clock.after(seconds(9), () => (state.connected = true));
  const { events } = await shot(seconds(50));
  expect(machine().status.state).toBe("espresso");
  expect(decaid.scale.service.weight).toBeGreaterThan(36);
  await ask("idle");
  const { received } = await listen(mock, SHOT_STATE);
  mock.advance(millis(100));
  expect(decisions(events)).toEqual(["advance/profileAdvance"]);
  expect(await received()).toMatchObject([
    { scaleLost: false },
    { scaleLost: true, scaleConnected: true, decision: { reason: "apiStop" } },
    { state: "finished" },
  ]);
});

test("without a scale, a shot stops at the target volume", async () => {
  decaid.scale.service.state.connected = false;
  await request(mock, "PUT", "/api/v1/workflow", { context: { targetWaterVolume: 40 } });
  const { events } = await shot();
  expect(decisions(events)).toEqual(["advance/profileAdvance", "stop/targetVolume"]);
});

test("a new target weight is for the next shot too", async () => {
  await wantYield(20);
  await shot();
  expect(Math.abs(decaid.scale.service.weight - 20)).toBeLessThan(1);
  await wantYield(30);
  await shot();
  expect(Math.abs(decaid.scale.service.weight - 30)).toBeLessThan(1);
});

test("a step can end at a weight", async () => {
  const [soak, pour] = DEFAULT_PROFILE.steps;
  const steps = [soak, { ...pour, weight: 10 }, { ...pour, name: "Decline", pressure: 6 }];
  await request(mock, "PUT", "/api/v1/workflow", { profile: { ...DEFAULT_PROFILE, steps } });
  const { snapshots, events } = await shot();
  expect(decisions(events)).toEqual(["advance/profileAdvance", "advance/profileSkip", "stop/targetWeight"]);
  expect(changes(snapshots.map(({ profileFrame }) => profileFrame))).toEqual([0, 1, 2, 0]);
});

test("a smooth step goes to its target bit by bit", async () => {
  const [soak, pour] = DEFAULT_PROFILE.steps;
  const ramp = { ...pour, transition: "smooth", pressure: 1, seconds: 10 };
  await request(mock, "PUT", "/api/v1/workflow", {
    profile: { ...DEFAULT_PROFILE, steps: [soak, { ...pour, seconds: 5 }, ramp, pour] },
  });
  const { snapshots } = await shot();
  const targets = snapshots.filter(({ profileFrame }) => profileFrame === 2).map((each) => each.targetPressure ?? 0);
  expect(targets[0]).toBeGreaterThan(8.5);
  expect(targets).toEqual(targets.toSorted((a, b) => b - a));
  expect(targets[50]).toBeCloseTo(5, 0);
  expect(targets.at(-1)).toBeLessThan(1.5);
});

test("a shot that's stopped says that it was asked to", async () => {
  await shot(seconds(12));
  const { received } = await listen(mock, SHOT_STATE);
  await received();
  await ask("idle");
  mock.advance(seconds(10));
  const events = (await received()) as ShotStateEvent[];
  expect(decisions(events)).toEqual(["stop/apiStop"]);
  expect(events.at(-1)).toMatchObject({ state: "idle", shotId: null });
});

test("a shot that's stopped before the pour is aborted", async () => {
  await shot(millis(300));
  const { received } = await listen(mock, SHOT_STATE);
  await received();
  await ask("idle");
  mock.advance(seconds(1));
  const events = (await received()) as ShotStateEvent[];
  expect(decisions(events)).toEqual(["abort/apiStop"]);
  expect(events.map(({ state }) => state)).toEqual(["preheating", "idle"]);
});

test("a step can be skipped", async () => {
  await shot(seconds(2));
  expect(machine().readings.profileFrame).toBe(0);
  await ask("skipStep");
  expect(machine().readings.profileFrame).toBe(1);
});

test("with a group head controller, it starts at the group head, and can still be stopped remotely", async () => {
  await start({ groupHeadController: true });
  expect(await request(mock, "GET", "/api/v1/machine/info")).toMatchObject({ body: { GHC: true } });
  for (const task of ["espresso", "steam", "hotWater", "flush"]) {
    await ask(task);
    expect(machine().status.state).toBe("idle");
  }
  machine().tapGroupHead("espresso");
  expect(machine().status.state).toBe("espresso");
  await ask("idle");
  mock.advance(seconds(1));
  expect(machine().status.state).toBe("idle");
  machine().tapGroupHead("steam");
  machine().tapGroupHead("steam");
  expect(machine().status).toEqual({ state: "steam", substate: "pouringDone" });
  mock.advance(seconds(6));
  expect(machine().status.state).toBe("idle");
});

test("steam gets ready, steams, puffs until it's stopped, and purges", async () => {
  await request(mock, "PUT", "/api/v1/workflow", { steamSettings: { duration: 5 } });
  const { received } = await listen(mock, SNAPSHOT);
  machine().tapGroupHead("steam");
  mock.advance(seconds(60));
  machine().tapGroupHead("steam");
  mock.advance(seconds(8));
  const steaming = ((await received()) as MachineSnapshot[]).map(statusOf);
  expect(changes(steaming)).toEqual([
    "idle/idle",
    "steam/preparingForShot",
    "steam/pouring",
    "steam/puffing",
    "steam/pouringDone",
    "idle/idle",
  ]);
  expect(steaming.filter((status) => status === "steam/pouring")).toHaveLength(50);
});

test("hot water stops at its volume, and lands on the scale", async () => {
  await request(mock, "PUT", "/api/v1/workflow", {
    hotWaterData: { targetTemperature: 80, duration: 30, volume: 100, flow: 5 },
  });
  machine().tapGroupHead("hotWater");
  mock.advance(seconds(19));
  expect(machine().status.state).toBe("hotWater");
  mock.advance(seconds(10));
  expect(machine().status.state).toBe("idle");
  expect(decaid.scale.service.weight).toBeCloseTo(100, 0);
});

test("a flush takes as long as it's set to, and nothing lands on the scale", async () => {
  machine().tapGroupHead("flush");
  mock.advance(seconds(9));
  expect(machine().status.state).toBe("flush");
  mock.advance(seconds(1));
  expect(machine().status.state).toBe("idle");
  expect(decaid.scale.service.weight).toBe(0);
});

/** How long it takes to be ready. */
function warmUp(): number {
  const from = mock.clock.now;
  while (machine().status.state === "heating") mock.advance(millis(100));
  return (mock.clock.now - from) / 1_000;
}

test("a machine that's cold heats up, and is ready 10 degrees before its target", async () => {
  machine().state.groupTemperature = celsius(20);
  expect(await request(mock, "GET", "/api/v1/machine/state")).toMatchObject({
    body: {
      state: { state: "heating", substate: "preparingForShot" },
      groupTemperature: 20,
      targetGroupTemperature: 90,
    },
  });
  const duration = warmUp();
  expect(machine().status).toEqual({ state: "idle", substate: "idle" });
  expect(machine().state.groupTemperature).toBeCloseTo(80, 0);
  expect(duration).toBeGreaterThan(110);
  expect(duration).toBeLessThan(130);
  // It goes on to its target, and stays there.
  mock.advance(seconds(90));
  expect(machine().state.groupTemperature).toBe(90);
});

// From https://github.com/decentespresso/decaid/issues/1396, all with a target of 94 degrees.
test.each([
  { from: 18.9, recorded: 143 },
  { from: 18.9, recorded: 148 },
  { from: 19.3, recorded: 144 },
  { from: 42.2, recorded: 115 },
])("from $from degrees, it's ready about when a real DE1 was", async ({ from, recorded }) => {
  const steps = DEFAULT_PROFILE.steps.map((step) => ({ ...step, temperature: 94 }));
  await request(mock, "POST", "/api/v1/machine/profile", { ...DEFAULT_PROFILE, steps });
  machine().state.groupTemperature = celsius(from);
  expect(Math.abs(warmUp() - recorded)).toBeLessThan(20);
});

test("a shot that's started while it's heating waits until it's ready", async () => {
  machine().state.groupTemperature = celsius(77);
  machine().tapGroupHead("espresso");
  mock.advance(seconds(9));
  expect(machine().status).toEqual({ state: "espresso", substate: "preparingForShot" });
  mock.advance(seconds(2));
  expect(machine().status.substate).toBe("preinfusion");
});

test("a machine that's hotter than it has to be is ready", () => {
  machine().state.groupTemperature = celsius(96);
  expect(machine().status).toEqual({ state: "idle", substate: "idle" });
});

test("it cools down asleep, and heats up once it's woken", async () => {
  // Without a group head controller, or it would refuse to start for that reason.
  await start({ groupHeadController: false });
  await ask("sleeping");
  mock.advance(seconds(120));
  expect(machine().status.state).toBe("sleeping");
  expect(machine().state.groupTemperature).toBeCloseTo(78);
  await ask("espresso");
  expect(machine().status.state).toBe("sleeping");
  await ask("idle");
  expect(machine().status.state).toBe("heating");
  mock.advance(seconds(8));
  expect(machine().status).toEqual({ state: "idle", substate: "idle" });
});

test.each(["DE1", "Bengle"] as const)("a %s has a group head controller unless it's told not to", async (model) => {
  await start({ model });
  expect(machine().groupHeadController).toBe(true);
  await start({ model, groupHeadController: false });
  expect(machine().groupHeadController).toBe(false);
  await ask("espresso");
  expect(machine().status.state).toBe("espresso");
});

test("an empty tank has to be filled first", async () => {
  machine().state.waterLevel = millimeters(5.5);
  machine().tapGroupHead("flush");
  mock.advance(seconds(11));
  expect(machine().status.state).toBe("needsWater");
  machine().tapGroupHead("espresso");
  await ask("idle");
  expect(machine().status.state).toBe("needsWater");
  machine().state.waterLevel = millimeters(40);
  mock.advance(millis(100));
  expect(machine().status.state).toBe("idle");
});

test("asks for water at another level, in whole millimeters", async () => {
  expect(await request(mock, "POST", "/api/v1/machine/waterLevels", { refillLevel: 12.7 })).toMatchObject({
    status: 202,
  });
  expect(await request(mock, "GET", "/api/v1/machine/waterLevels")).toMatchObject({ body: { refillLevel: 12 } });
  machine().state.waterLevel = millimeters(11);
  mock.advance(millis(100));
  expect(machine().status.state).toBe("needsWater");
});

test("reports its water every second, and its shot settings when they change", async () => {
  const water = await listen(mock, "ws/v1/machine/waterLevels");
  const settings = await listen(mock, "ws/v1/machine/shotSettings");
  mock.advance(seconds(2));
  expect(await water.received()).toEqual(Array(3).fill({ currentLevel: 50, refillLevel: 5 }));
  expect(await settings.received()).toMatchObject([{ targetSteamTemp: 150 }]);
  // Steam that isn't hot enough to be any is off.
  await request(mock, "PUT", "/api/v1/workflow", { steamSettings: { targetTemperature: 100 } });
  mock.advance(seconds(1));
  expect(await settings.received()).toMatchObject([{ targetSteamTemp: 0 }]);
  expect(await request(mock, "GET", "/api/v1/machine/waterLevels")).toMatchObject({ body: { currentLevel: 50 } });
  await request(mock, "POST", "/api/v1/machine/shotSettings", { targetSteamTemp: 140 });
  mock.advance(seconds(1));
  expect(await settings.received()).toEqual([{ targetSteamTemp: 140 }]);
});

test("a DE1 has none of a Bengle's capabilities", async () => {
  const capabilities = () => request(mock, "GET", "/api/v1/machine/capabilities");
  expect(await capabilities()).toEqual({ status: 200, body: { capabilities: [] } });
  await start({ model: "Bengle" });
  expect(await capabilities()).toMatchObject({ body: { capabilities: expect.arrayContaining(["cupWarmer"]) } });
});

test("a machine that's disconnected goes silent, but keeps its channels open", async () => {
  await shot(seconds(12));
  const snapshots = await listen(mock, SNAPSHOT);
  const events = await listen(mock, SHOT_STATE);
  await snapshots.received();
  await events.received();
  machine().state.connected = false;
  mock.advance(seconds(1));
  expect(await snapshots.received()).toEqual([]);
  expect(await events.received()).toMatchObject([
    { event: "terminal", decision: { reason: "disconnected" } },
    { state: "idle", shotId: null },
  ]);
  machine().state.connected = true;
  mock.advance(millis(100));
  expect(await snapshots.received()).toHaveLength(1);
});

test("an error ends a shot", async () => {
  await shot(seconds(12));
  const events = await listen(mock, SHOT_STATE);
  await events.received();
  machine().state.activity = { type: "other", status: { state: "error", substate: "idle" } };
  mock.advance(seconds(1));
  expect(await events.received()).toMatchObject([
    { event: "terminal", decision: { reason: "error" } },
    { state: "finished" },
    { state: "idle" },
  ]);
});

test("what isn't simulated yet fails the test", async () => {
  await expect(ask("descaling")).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("can't go to descaling yet");
  mock = await MockDecaid.start();
});

test("a shot is the same every time", async () => {
  const first = await shot();
  await start();
  expect(await shot()).toEqual(first);
});

test("the workflow keeps what isn't changed, and leaves out what's cleared", async () => {
  const get = () => request(mock, "GET", "/api/v1/workflow");
  const before = (await get()).body as { profileHash: string };
  await request(mock, "PUT", "/api/v1/workflow", { context: { coffeeName: "Yirgacheffe", targetYield: 40 } });
  expect((await get()).body).toMatchObject({
    context: { targetDoseWeight: 18, targetYield: 40, coffeeName: "Yirgacheffe" },
    steamSettings: { duration: 50 },
    profileHash: before.profileHash,
  });
  await request(mock, "PUT", "/api/v1/workflow", { context: { coffeeName: null } });
  expect((await get()).body).toMatchObject({ context: { targetDoseWeight: 18, targetYield: 40 } });
  expect(JSON.stringify((await get()).body)).not.toContain("coffeeName");

  const renamed = await request(mock, "PUT", "/api/v1/workflow", {
    profile: { ...DEFAULT_PROFILE, title: "Mine" },
  });
  expect(renamed.body).toMatchObject({ profile: { title: "Mine" }, profileHash: before.profileHash });
  const hotter = DEFAULT_PROFILE.steps.map((step) => ({ ...step, temperature: 95 }));
  await request(mock, "PUT", "/api/v1/workflow", { profile: { ...DEFAULT_PROFILE, steps: hotter } });
  expect((await get()).body).not.toMatchObject({ profileHash: before.profileHash });
  expect(machine().readings.targetGroupTemperature).toBe(95);
});

test("a target weight of 0 is none", async () => {
  await start({ model: "Bengle" });
  await wantYield(0);
  await shot();
  expect(machine().status.state).toBe("espresso");
  expect(machine().state.stopAtWeight).toBe(grams(0));
});
