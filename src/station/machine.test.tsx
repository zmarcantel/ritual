// Against the mock, over a real network connection.

import { render, screen } from "@solidjs/testing-library";
import { Show, until } from "solid-js";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { Espresso } from "../../test/mock/devices/espresso.ts";
import type { MachineOptions } from "../../test/mock/devices/machine.ts";
import { request } from "../../test/mock/server/client.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { celsius, millimetres, millis } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import type { CommandResult } from "./command.ts";
import type { Machine, Starting } from "./machine.ts";
import type { Operation } from "./machine-state.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
let transport: Transport;
let station: Station;
async function start(options?: MachineOptions): Promise<Machine> {
  decaid = simulate(mock, options);
  decaid.settings.service.state.gatewayMode = "tracking";
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  return until(() => (station.machine?.readings ? station.machine : undefined));
}
beforeEach(async () => {
  mock = await MockDecaid.start();
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
});

/** Lets the simulation go on, a tick at a time, until the promise is settled. */
async function whileMoving<T>(promise: Promise<T>): Promise<T> {
  let isSettled = false;
  void promise.finally(() => (isSettled = true));
  while (!isSettled) {
    mock.advance(millis(100));
    await new Promise((resolve) => setImmediate(resolve));
  }
  return promise;
}
/** Moves the simulation until something is true. */
const reach = <T,>(isTrue: () => T) => whileMoving(until(isTrue));

async function fromScreen(machine: Machine): Promise<Extract<Starting, { type: "fromScreen" }>> {
  return until(() => (machine.starting.type === "fromScreen" ? machine.starting : undefined));
}

test("every reading follows the machine", async () => {
  const machine = await start();
  expect(machine.readings).toMatchObject({ state: { type: "ready" }, pressure: 0, flow: 0, groupTemperature: 90 });
  await until(() => machine.water && machine.shotSettings && machine.profile);
  expect(machine.water).toEqual({ level: 50, refillLevel: 5 });
  expect(machine.shotSettings).toEqual({
    steam: { temperature: 150, duration: 50 },
    hotWater: { temperature: 75, volume: 50, duration: 30 },
  });
  expect(machine.profile).toEqual({ title: "Simple", steps: [{ name: "Preinfusion" }, { name: "Pour" }] });

  decaid.machine.service.state.groupTemperature = celsius(20);
  decaid.machine.service.state.waterLevel = millimetres(30);
  await reach(() => machine.readings?.state.type === "heating" && machine.water?.level === 30);
  expect(machine.readings?.groupTemperature).toBeLessThan(30);

  const { steps, ...profile } = decaid.workflow.service.state.current.profile;
  await request(mock, "PUT", "/api/v1/workflow", {
    profile: { ...profile, title: "Other", steps: steps.slice(1) },
    steamSettings: { duration: 20 },
  });
  await reach(() => machine.profile?.title === "Other" && machine.shotSettings?.steam.duration === 20);
  expect(machine.profile?.steps).toEqual([{ name: "Pour" }]);
});

test.for<Operation>(["espresso", "steam", "hotWater", "flush"])(
  "without a group head controller, %s starts and stops from the screen",
  async (what) => {
    const machine = await start({ groupHeadController: false });
    const starting = await fromScreen(machine);
    expect(await whileMoving(starting.start(what))).toEqual({ type: "done" });
    expect(machine.readings?.state.type).toBe(what);
    expect(await whileMoving(machine.stop())).toEqual({ type: "done" });
    await reach(() => machine.readings?.state.type === "ready");
    expect(decaid.machine.service.state.activity.type).toBe("idle");
  },
);

test.for<Operation>(["espresso", "steam", "hotWater", "flush"])(
  "with a group head controller, %s starts there, and stops from the screen",
  async (what) => {
    const machine = await start({ groupHeadController: true });
    expect(machine.starting).toEqual({ type: "atGroupHead" });
    decaid.machine.service.tapGroupHead(what);
    await reach(() => machine.readings?.state.type === what);
    expect(machine.starting).toEqual({ type: "atGroupHead" });
    expect(await whileMoving(machine.stop())).toEqual({ type: "done" });
  },
);

test("it goes to sleep and wakes up, with a group head controller too", async () => {
  const machine = await start({ groupHeadController: true });
  expect(await whileMoving(machine.sleep())).toEqual({ type: "done" });
  expect(machine.readings?.state).toEqual({ type: "sleeping" });
  expect(await whileMoving(machine.wake())).toEqual({ type: "done" });
  expect(machine.readings?.state).toEqual({ type: "ready" });
});

test("a machine that's gone can't be told anything", async () => {
  const machine = await start();
  decaid.machine.service.state.connected = false;
  const result: CommandResult = await machine.stop();
  expect(result).toEqual({
    type: "refused",
    reason: "DeviceNotConnectedException: machine not connected",
  });
});

test("a page only redraws what changed", async () => {
  const machine = await start();
  const drawn = { state: 0, pressure: 0, steam: 0 };
  const draw = (what: keyof typeof drawn, value: unknown) => {
    drawn[what]++;
    return String(value);
  };
  render(() => (
    <Show when={machine.readings}>
      {(readings) => (
        <>
          <p role="status">{draw("state", readings().state.type)}</p>
          <p role="meter">{draw("pressure", readings().pressure)}</p>
          <p>{draw("steam", readings().steamTemperature)}</p>
        </>
      )}
    </Show>
  ));
  const shot = new Espresso(decaid.machine.service.state.profile);
  decaid.machine.service.state.activity = { type: "espresso", shot };
  await reach(() => (machine.readings?.pressure ?? 0) > 5);
  expect(Number(screen.getByRole("meter").textContent)).toBeGreaterThan(5);
  expect(screen.getByRole("status")).toHaveTextContent("espresso");
  expect(drawn.pressure).toBeGreaterThan(10);
  expect(drawn).toMatchObject({ state: 2, steam: 1 });
});
