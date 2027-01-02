// Against the mock, over a real network connection. `until` waits for something to be true, however long it takes.

import { render, screen } from "@solidjs/testing-library";
import { For, until } from "solid-js";
import { afterEach, beforeEach, expect, expectTypeOf, test, vi } from "vitest";
import { RETRY_AFTER_MS } from "../decaid/channel.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { Basket } from "../../test/mock/devices/sensors.ts";
import { disconnect, status, tampered } from "../../test/mock/faults/outcome.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { millis } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
import type { Machine } from "./machine.ts";
import { createStation, type Connection, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
let transport: Transport;
let station: Station;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  decaid.settings.service.state.gatewayMode = "tracking";
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});

const start = () => (station = createStation(transport));
const connectionIs = (type: Connection["type"]) => until(() => station.connection.type === type);
const machineIs = (id: string) => until(() => station.machine?.id === id && station.machine);
const isKnown = (machine: Machine) => until(() => machine.capabilities);
/** Lets the mock send what has changed. */
const tick = () => mock.advance(millis(100));

test("connects, and lists the devices", async () => {
  start();
  expect(station.connection).toEqual({ type: "connecting" });
  expect(station.devices).toEqual([]);
  expect(station.machine).toBeUndefined();

  await connectionIs("ready");
  await machineIs("mock-de1");
  expect(station.devices).toEqual([
    { id: "mock-de1", name: "DE1", type: "machine", state: "connected", isShotScale: false },
    { id: "mock-scale", name: "Mock Scale", type: "scale", state: "connected", isShotScale: true },
  ]);
});

test("another machine has its own capabilities", async () => {
  start();
  const de1 = await machineIs("mock-de1");
  expect(await isKnown(de1)).toEqual(new Set());

  decaid.machine.service.replaceWith({ model: "Bengle" });
  tick();
  const bengle = await machineIs("mock-bengle");
  expect((await isKnown(bengle)).has("cupWarmer")).toBe(true);
  expect(de1.capabilities).toEqual(new Set());

  decaid.machine.service.replaceWith({ model: "DE1" });
  tick();
  expect(await isKnown(await machineIs("mock-de1"))).toEqual(new Set());
});

test("a machine that comes back is a new one, and is asked again", async () => {
  start();
  const before = await machineIs("mock-de1");
  await isKnown(before);

  decaid.machine.service.state.connected = false;
  tick();
  await until(() => !station.machine);
  expect(station.devices[0]).toMatchObject({ id: "mock-de1", state: "disconnected" });

  decaid.machine.use(() => ({
    onReply: () => tampered(() => ({ capabilities: ["preheat", "from a newer Decaid", 1] })),
  }));
  decaid.machine.service.state.connected = true;
  tick();
  const after = await machineIs("mock-de1");
  expect(after).not.toBe(before);
  expect(await isKnown(after)).toEqual(new Set(["preheat"]));
});

test("knows what the machine, the scale and Decaid say about themselves", async () => {
  start();
  const machine = await machineIs("mock-de1");
  expect(await until(() => machine.info)).toMatchObject({ serialNumber: expect.any(String) as string });
  expect(await until(() => station.scale?.firmware)).toBe("1.0");
  expect(await until(() => station.decaid)).toEqual({ version: "0.9.5", address: "192.168.1.24" });
  // As when the tablet has no network.
  decaid.info.service.state.localIp = "";
  station.close();
  start();
  expect(await until(() => station.decaid)).toEqual({ version: "0.9.5", address: undefined });
});

const idOf = (id: string) => until(() => station.devices.find((device) => device.id === id)?.id);

test("a scale that was off is found once it's on again, and what its battery was is remembered", async () => {
  start();
  const id = await idOf("mock-scale");
  await reach(mock, () => station.scale?.readings);
  decaid.scale.service.state.connected = false;
  await reach(mock, () => !station.scale);
  expect(station.lastBattery).toEqual({ "mock-scale": 100 });

  expect(await station.reconnect(id)).toEqual({ type: "notFound" });
  expect(station.scale).toBeUndefined();

  decaid.devices.service.state.inReach.add("mock-scale");
  // Decaid's list comes a moment after its answer, and only then is it done.
  expect(await whileMoving(mock, station.reconnect(id))).toEqual({ type: "done" });
  expect(station.scale?.id).toBe("mock-scale");
});

test("a thermometer that Decaid sees can be connected to", async () => {
  decaid.sensors.service.state.seen.set("basket", new Basket());
  decaid.devices.service.state.inReach.add("basket");
  start();
  const id = await idOf("basket");
  expect(station.sensors).toEqual([]);
  expect(await whileMoving(mock, station.reconnect(id))).toEqual({ type: "done" });
});

test.for(["disabled", "full"] as const)("in the mode %s there's nothing but a way out of it", async (mode) => {
  decaid.settings.service.state.gatewayMode = mode;
  start();
  await connectionIs("wrongMode");
  const { connection } = station;
  if (connection.type !== "wrongMode") throw new Error("It's in the wrong mode.");
  expect(connection.mode).toBe(mode);
  // First-time setup says which scale there is.
  expect(station.devices).toHaveLength(2);
  expect(station.machine).toBeUndefined();
  expect(station.scale).toBeUndefined();
  // Only when asked.
  expect(decaid.settings.service.state.gatewayMode).toBe(mode);

  expect(await connection.switchToTracking()).toEqual({ type: "done" });
  await connectionIs("ready");
  expect(decaid.settings.service.state.gatewayMode).toBe("tracking");
  await machineIs("mock-de1");
  expect(station.scale?.id).toBe("mock-scale");
});

test("says why it couldn't switch", async () => {
  decaid.settings.service.state.gatewayMode = "full";
  start();
  await connectionIs("wrongMode");
  const { connection } = station;
  if (connection.type !== "wrongMode") throw new Error("It's in the wrong mode.");

  let remove = decaid.settings.use(() => ({ onReply: () => status(400, { message: "no" }) }));
  expect(await connection.switchToTracking()).toEqual({ type: "refused", reason: "no" });
  remove();
  remove = decaid.settings.use(() => ({ onReply: () => disconnect() }));
  expect(await connection.switchToTracking()).toEqual({ type: "unreachable" });
  remove();
  // Decaid says that it did, and then that it's still in the other mode.
  decaid.settings.use(() => ({
    onReply: () => tampered((body) => body && { gatewayMode: "full" }),
  }));
  expect(await connection.switchToTracking()).toEqual({ type: "unconfirmed" });
  expect(station.connection.type).toBe("wrongMode");
});

test("a mode from a newer Decaid is a wrong one too", async () => {
  decaid.settings.use(() => ({ onReply: () => tampered(() => ({ gatewayMode: "shared" })) }));
  start();
  await connectionIs("wrongMode");
  expect(station.connection).toMatchObject({ mode: "unknown" });
});

test("while Decaid is gone there are no devices, and it all comes back", async () => {
  start();
  const before = await machineIs("mock-de1");
  const port = Number(mock.host.split(":")[1]);
  await mock.close();
  await connectionIs("lost");
  expect(station.devices).toEqual([]);
  expect(station.machine).toBeUndefined();
  expect(station.scale).toBeUndefined();

  mock = await MockDecaid.start({ port });
  decaid = simulate(mock, { model: "Bengle" });
  decaid.settings.service.state.gatewayMode = "tracking";
  await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS[0]);
  await connectionIs("ready");
  const after = await machineIs("mock-bengle");
  expect(after).not.toBe(before);
  expect(station.devices.map(({ id }) => id)).toEqual(["mock-bengle", "mock-scale"]);
});

test("a device or a state from a newer Decaid is still listed", async () => {
  decaid.devices.use(() => ({
    onPush: () => tampered(() => ({ devices: [{ id: "x", name: "Kettle", type: "kettle", state: "boiling" }] })),
  }));
  start();
  await until(() => station.devices.length > 0);
  expect(station.devices).toEqual([
    { id: "x", name: "Kettle", type: "other", state: "disconnected", isShotScale: false },
  ]);
});

test("a page only redraws what changed", async () => {
  start();
  await machineIs("mock-de1");
  // Counts how often the page asks for a name or a state.
  const drawn: string[] = [];
  const draw = (text: string) => {
    drawn.push(text);
    return text;
  };
  render(() => (
    <For each={station.devices}>
      {(device) => (
        <p>
          <b>{draw(device.name)}</b> <i>{draw(device.state)}</i>
        </p>
      )}
    </For>
  ));
  expect(drawn).toEqual(["DE1", "connected", "Mock Scale", "connected"]);

  decaid.machine.service.state.connected = false;
  tick();
  await until(() => !station.machine);
  expect(screen.getByText("disconnected")).toBeInTheDocument();
  expect(drawn.slice(4)).toEqual(["disconnected"]);
});

test("a capability that no machine has doesn't compile", async () => {
  start();
  const capabilities = await isKnown(await machineIs("mock-de1"));
  // @ts-expect-error There's no such capability.
  expect(capabilities.has("cupwarmer")).toBe(false);
  expectTypeOf<string>().not.toExtend<Machine["id"]>();
});

test("a machine that goes away while it pours leaves a shot that nobody saw the end of", async () => {
  start();
  await reach(mock, () => station.scale?.readings && station.machine?.readings && station.machine.recipe);
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.shots.latest?.phase === "pouring");
  decaid.machine.service.state.connected = false;
  await reach(mock, () => !station.machine);
  expect(station.shots.latest?.phase).toBe("unseen");
});
