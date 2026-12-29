// Against the mock, over a real network connection.

import { render, screen } from "@solidjs/testing-library";
import { Show, until } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { Espresso } from "../../test/mock/devices/espresso.ts";
import type { MachineOptions } from "../../test/mock/devices/machine.ts";
import { request } from "../../test/mock/server/client.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { celsius, millimeters } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import type { CommandResult } from "./command.ts";
import type { Machine, Starting } from "./machine.ts";
import type { Operation } from "./machine-state.ts";
import { reach, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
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
  stopRitualsClock();
  mock = await MockDecaid.start();
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});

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
  expect(machine.profile).toEqual({
    title: "Simple",
    isForDrinking: true,
    steps: [{ name: "Preinfusion" }, { name: "Pour" }],
  });

  decaid.machine.service.state.groupTemperature = celsius(20);
  decaid.machine.service.state.waterLevel = millimeters(30);
  await reach(mock, () => machine.readings?.state.type === "heating" && machine.water?.level === 30);
  expect(machine.readings?.groupTemperature).toBeLessThan(30);

  const { steps, ...profile } = decaid.workflow.service.state.current.profile;
  await request(mock, "PUT", "/api/v1/workflow", {
    profile: { ...profile, title: "Other", steps: steps.slice(1) },
    steamSettings: { duration: 20 },
  });
  await reach(mock, () => machine.profile?.title === "Other" && machine.shotSettings?.steam.duration === 20);
  expect(machine.profile?.steps).toEqual([{ name: "Pour" }]);
});

test("the level that it asks for water at can change, and shows at once", async () => {
  const machine = await start();
  await until(() => machine.water && machine.info);
  expect(machine.info?.hasRefillKit).toBe(false);
  expect(await machine.refillAt(8)).toEqual({ type: "done" });
  await until(() => machine.water?.refillLevel === 8);
  expect(machine.water).toEqual({ level: 50, refillLevel: 8 });
  expect(decaid.machine.service.state.refillLevel).toBe(8);
});

test.for<Operation>(["espresso", "steam", "hotWater", "flush"])(
  "without a group head controller, %s starts and stops from the screen",
  async (what) => {
    const machine = await start({ groupHeadController: false });
    const starting = await fromScreen(machine);
    expect(await whileMoving(mock, starting.start(what))).toEqual({ type: "done" });
    expect(machine.readings?.state.type).toBe(what);
    expect(await whileMoving(mock, machine.stop())).toEqual({ type: "done" });
    await reach(mock, () => machine.readings?.state.type === "ready");
    expect(decaid.machine.service.state.activity.type).toBe("idle");
  },
);

test.for<Operation>(["espresso", "steam", "hotWater", "flush"])(
  "with a group head controller, %s starts there, and stops from the screen",
  async (what) => {
    const machine = await start({ groupHeadController: true });
    expect(machine.starting).toEqual({ type: "atGroupHead" });
    decaid.machine.service.tapGroupHead(what);
    await reach(mock, () => machine.readings?.state.type === what);
    expect(machine.starting).toEqual({ type: "atGroupHead" });
    expect(await whileMoving(mock, machine.stop())).toEqual({ type: "done" });
  },
);

test("it goes to sleep and wakes up, with a group head controller too", async () => {
  const machine = await start({ groupHeadController: true });
  expect(await whileMoving(mock, machine.sleep())).toEqual({ type: "done" });
  expect(machine.readings?.state).toEqual({ type: "sleeping" });
  expect(await whileMoving(mock, machine.wake())).toEqual({ type: "done" });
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
  await reach(mock, () => (machine.readings?.pressure ?? 0) > 5);
  expect(Number(screen.getByRole("meter").textContent)).toBeGreaterThan(5);
  expect(screen.getByRole("status")).toHaveTextContent("espresso");
  expect(drawn.pressure).toBeGreaterThan(10);
  expect(drawn).toMatchObject({ state: 2, steam: 1 });
});
