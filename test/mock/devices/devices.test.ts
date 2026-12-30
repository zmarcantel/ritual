// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import { listen, request } from "../server/client.ts";
import { MockDecaid } from "../server/server.ts";
import { millis } from "../server/units.ts";
import { simulate } from "../simulate.ts";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
beforeEach(async () => {
  mock = await MockDecaid.start();
  decaid = simulate(mock);
});
afterEach(() => mock.close());

const de1 = { id: "mock-de1", name: "DE1", type: "machine", state: "connected", available: true };
const scale = { id: "mock-scale", type: "scale", state: "connected", available: true, connectionRole: "primary" };
const gone = { state: "disconnected", available: false };

test("the list of devices is sent when it changes, and still has those that are gone", async () => {
  const { received } = await listen(mock, "ws/v1/devices");
  expect(await received()).toMatchObject([{ devices: [de1, scale], connectionStatus: { phase: "ready" } }]);

  decaid.scale.service.state.connected = false;
  mock.advance(millis(1_000));
  // Only one, because nothing else changed in that second.
  expect(await received()).toMatchObject([{ devices: [de1, { id: "mock-scale", ...gone }] }]);

  decaid.machine.service.replaceWith({ model: "Bengle" });
  mock.advance(millis(100));
  expect(await received()).toMatchObject([
    { devices: [{ id: "mock-bengle", name: "Bengle", state: "connected" }, { ...de1, ...gone }, gone] },
  ]);

  decaid.machine.service.state.connected = false;
  mock.advance(millis(100));
  expect(await received()).toMatchObject([{ devices: [gone, gone, gone], connectionStatus: { phase: "idle" } }]);
});

test("only what a search finds can be connected to", async () => {
  const search = () => request(mock, "POST", "/api/v1/devices/scan?connect=false");
  const connect = (deviceId: string) => request(mock, "PUT", "/api/v1/devices/connect", { deviceId });
  expect(await connect("mock-scale")).toMatchObject({ status: 200, body: { outcome: "alreadyConnected" } });
  expect(await connect("unknown")).toMatchObject({ status: 404 });

  decaid.scale.service.state.connected = false;
  expect(await search()).toMatchObject({ body: [de1, { id: "mock-scale", ...gone }] });
  expect(await connect("mock-scale")).toMatchObject({ status: 404 });

  decaid.devices.service.state.inReach.add("mock-scale");
  // Decaid doesn't know yet that it's back.
  expect(await connect("mock-scale")).toMatchObject({ status: 404 });
  expect(await search()).toMatchObject({ body: [de1, { id: "mock-scale", state: "disconnected", available: true }] });
  expect(await connect("mock-scale")).toMatchObject({ status: 200, body: { outcome: "connected" } });
  expect(await request(mock, "GET", "/api/v1/devices")).toMatchObject({ body: [de1, scale] });
});

test("the gateway mode can be read and changed", async () => {
  expect(await request(mock, "GET", "/api/v1/settings")).toMatchObject({
    status: 200,
    body: { gatewayMode: "disabled", blockOnNoScale: false },
  });
  expect(await request(mock, "POST", "/api/v1/settings", { gatewayMode: "tracking" })).toEqual({
    status: 200,
    body: null,
  });
  expect(decaid.shots.service.state.gatewayMode).toBe("tracking");
  expect(await request(mock, "GET", "/api/v1/settings")).toMatchObject({ body: { gatewayMode: "tracking" } });
});

test.for([
  [{ gatewayMode: "tracking", keepAwake: true }, "setting keepAwake"],
  [{ gatewayMode: null }, "without gatewayMode"],
] as const)("a setting that isn't simulated fails the test: %o", async ([body, error]) => {
  await expect(request(mock, "POST", "/api/v1/settings", body)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow(error);
  mock = await MockDecaid.start();
});
