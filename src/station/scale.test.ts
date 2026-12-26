// Against the mock, over a real network connection.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { grams } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
import { createStation, type Station } from "./station.ts";
import type { Scale } from "./scale.ts";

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
  station = createStation(transport);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});

const isWeighing = (): Promise<Scale> => reach(mock, () => (station.scale?.readings ? station.scale : undefined));

test("weight and flow follow a shot", async () => {
  const scale = await isWeighing();
  expect(scale.id).toBe("mock-scale");
  expect(scale.readings).toEqual({ weight: 0, flow: 0, battery: 100 });

  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => (scale.readings?.weight ?? 0) > 20);
  expect(scale.readings?.flow).toBeGreaterThan(0.5);
  await reach(mock, () => station.machine?.readings?.state.type === "ready");
  // Decaid stopped it at the target weight, which is 36 g.
  expect(scale.readings?.weight).toBeGreaterThan(33);
  expect(scale.readings?.weight).toBeLessThan(39);
});

test("a cup can be tared", async () => {
  const scale = await isWeighing();
  decaid.scale.service.state.load = grams(250);
  await reach(mock, () => scale.readings?.weight === 250);
  expect(await whileMoving(mock, scale.tare())).toEqual({ type: "done" });
  expect(scale.readings?.weight).toBe(0);
  decaid.scale.service.state.load = grams(200);
  await reach(mock, () => scale.readings?.weight === -50);
});

test("a scale that's gone can't be tared, and one that comes back is a new one", async () => {
  const before = await isWeighing();
  decaid.scale.service.state.connected = false;
  expect(await before.tare()).toMatchObject({ type: "refused" });
  await reach(mock, () => !station.scale);
  expect(before.readings).toBeUndefined();
  expect(station.machine?.id).toBe("mock-de1");

  decaid.scale.service.state.connected = true;
  expect(await isWeighing()).not.toBe(before);
});
