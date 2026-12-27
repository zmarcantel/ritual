// What becomes of Reconnect with every answer that Decaid can give. How it goes with devices is in station.test.tsx.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ScriptedTransport } from "../../test/scripted-transport.ts";
import type { DeviceInfo } from "../../.decaid/websocket-schemas.ts";
import type { DeviceId } from "./devices.ts";
import { reconnect } from "./reconnect.ts";

const SCAN = "POST /api/v1/devices/scan";
const CONNECT = "PUT /api/v1/devices/connect";
const ID = "scale" as DeviceId;
const inSight: DeviceInfo = { id: ID, name: "Lunar", type: "scale", state: "disconnected", available: true };

let decaid: ScriptedTransport;
beforeEach(() => {
  vi.useFakeTimers();
  decaid = new ScriptedTransport();
});
afterEach(() => vi.useRealTimers());

test.for([
  ["is gone", [{ ...inSight, available: false }], { type: "notFound" }],
  ["isn't in the list any more", [], { type: "notFound" }],
  ["came back by itself", [{ ...inSight, state: "connected" }], { type: "done" }],
  ["is in something that isn't a list", { error: "busy" }, { type: "unconfirmed" }],
] as const)("a device that %s isn't connected to", async ([, body, expected]) => {
  const result = reconnect(decaid, ID);
  await decaid.answer(SCAN, { type: "ok", body: body as never });
  expect(await result).toEqual(expected);
  expect(decaid.asking(CONNECT)).toBe(0);
});

test("a search that Decaid refuses, or doesn't answer, says so", async () => {
  const refused = reconnect(decaid, ID);
  await decaid.answer(SCAN, { type: "refused", status: 500, reason: "Bluetooth is off" });
  expect(await refused).toEqual({ type: "refused", reason: "Bluetooth is off" });
  const unreachable = reconnect(decaid, ID);
  await decaid.answer(SCAN, { type: "unreachable" });
  expect(await unreachable).toEqual({ type: "unreachable" });
});

test.for([
  [404, { type: "notFound" }],
  [504, { type: "refused", reason: "no" }],
] as const)("connecting that ends in a %i", async ([status, expected]) => {
  const result = reconnect(decaid, ID);
  await decaid.answer(SCAN, { type: "ok", body: [inSight] });
  await decaid.answer(CONNECT, { type: "refused", status, reason: "no" });
  expect(await result).toEqual(expected);
});
