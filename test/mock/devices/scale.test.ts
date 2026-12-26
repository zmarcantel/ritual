// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import type { ScaleSnapshot } from "../../../.decaid/websocket-schemas.ts";
import { listen, request } from "../server/client.ts";
import { MockDecaid } from "../server/server.ts";
import { simulate } from "../simulate.ts";
import { grams, millis, seconds } from "../server/units.ts";

const SCALE = "ws/v1/scale/snapshot";
const BY_ID = "ws/v1/scales/mock-scale/snapshot";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
beforeEach(async () => {
  // As in Decaid's spec. What it really sends is in deviations.test.ts.
  mock = await MockDecaid.start({ deviations: [] });
  decaid = simulate(mock);
});
afterEach(() => mock.close());

const scale = () => decaid.scale.service;
const command = (name: string) => request(mock, "PUT", `/api/v1/scale/${name}`);

test("says that it's connected, and then what it weighs", async () => {
  const both = [await listen(mock, SCALE), await listen(mock, BY_ID)] as const;
  scale().state.load = grams(18.04);
  mock.advance(millis(200));
  const timestamp = "2026-01-01T08:00:00.200Z";
  expect(await both[0].received()).toEqual([
    { status: "connected" },
    { timestamp, weight: 18, weightFlow: 0, battery: 100, timerValue: null },
  ]);
  expect(await both[1].received()).toEqual([
    { status: "connected" },
    { timestamp, weight: 18, batteryLevel: 100, timerValue: null, flow: null },
  ]);
});

test("follows the machine during a shot, and shows its flow", async () => {
  scale().state.load = grams(250);
  const { received } = await listen(mock, SCALE);
  await request(mock, "PUT", "/api/v1/machine/state/espresso");
  mock.advance(seconds(60));
  const readings = ((await received()) as ScaleSnapshot[]).slice(1);
  const weights = readings.map(({ weight = 0 }) => weight);
  // Decaid tares it when the shot starts, so the cup doesn't count.
  expect(weights[0]).toBe(0);
  expect(weights).toEqual(weights.toSorted((a, b) => a - b));
  expect(Math.max(...readings.map(({ weightFlow = 0 }) => weightFlow))).toBeCloseTo(2, 0);
  expect(readings.at(-1)).toMatchObject({ weightFlow: 0 });

  // Its timer runs from the pour until the end.
  const { timerValue } = readings.at(-1) ?? {};
  expect(timerValue).toBeGreaterThan(20_000);
  expect(timerValue).toBeLessThan(35_000);
});

test("can be tared, which doesn't look like flow", async () => {
  scale().state.load = grams(200);
  mock.advance(seconds(1));
  expect(await command("tare")).toEqual({ status: 200, body: undefined });
  const { received } = await listen(mock, SCALE);
  mock.advance(millis(400));
  expect((await received()).slice(1)).toMatchObject(Array(2).fill({ weight: 0, weightFlow: 0 }));
  scale().state.load = grams(210);
  expect(scale().weight).toBe(10);
  expect(await request(mock, "PUT", "/api/v1/scales/mock-scale/tare")).toMatchObject({ status: 200 });
  expect(scale().weight).toBe(0);
});

test("its timer starts, stops, goes on and resets", async () => {
  const elapsed = () => scale().state.timer.elapsed;
  await command("timer/start");
  mock.advance(seconds(3));
  await command("timer/stop");
  mock.advance(seconds(3));
  expect(elapsed()).toBe(3_000);
  await command("timer/start");
  mock.advance(seconds(1));
  expect(elapsed()).toBe(4_000);
  await command("timer/reset");
  mock.advance(seconds(1));
  expect(elapsed()).toBeNull();
});

test("says when it's disconnected and when it's back, and refuses commands in between", async () => {
  const both = [await listen(mock, SCALE), await listen(mock, BY_ID)];
  for (const { received } of both) await received();
  scale().state.connected = false;
  mock.advance(seconds(1));
  for (const { received } of both) expect(await received()).toEqual([{ status: "disconnected" }]);

  for (const name of ["tare", "timer/start", "timer/stop", "timer/reset"]) {
    expect(await command(name)).toEqual({
      status: 500,
      body: { error: "DeviceNotConnectedException: scale not connected" },
    });
  }
  expect(await request(mock, "GET", "/api/v1/scale/info")).toEqual({ status: 503, body: undefined });
  expect(await (await listen(mock, SCALE)).received()).toEqual([{ status: "disconnected" }]);

  scale().state.connected = true;
  mock.advance(millis(200));
  for (const { received } of both) expect(await received()).toMatchObject([{ status: "connected" }, { weight: 0 }]);
});

test("only has a battery level if the scale says so", async () => {
  expect(await request(mock, "GET", "/api/v1/scale/info")).toMatchObject({ body: { batteryLevel: 100 } });
  scale().state.battery = null;
  expect((await request(mock, "GET", "/api/v1/scale/info")).body).toEqual({ firmwareVersion: "1.0" });
});

test("an unknown scale isn't found", async () => {
  expect(await request(mock, "PUT", "/api/v1/scales/other/tare")).toEqual({ status: 404, body: undefined });
});

test("is gone while the machine sleeps, and comes back a while after", async () => {
  mock.advance(seconds(1));
  await request(mock, "PUT", "/api/v1/machine/state/sleeping");
  mock.advance(seconds(60));
  expect(scale().state.connected).toBe(false);
  await request(mock, "PUT", "/api/v1/machine/state/idle");
  mock.advance(seconds(3));
  expect(scale().state.connected).toBe(false);
  mock.advance(millis(500));
  expect(scale().state.connected).toBe(true);
});

test("a shot that starts before the scale is back doesn't stop at its weight", async () => {
  await request(mock, "PUT", "/api/v1/machine/state/sleeping");
  mock.advance(seconds(1));
  await request(mock, "PUT", "/api/v1/machine/state/idle");
  mock.advance(seconds(1));
  await request(mock, "PUT", "/api/v1/machine/state/espresso");
  mock.advance(seconds(120));
  // The target is 36 g.
  expect(scale().state.load).toBeGreaterThan(50);
});

test("one that was gone already doesn't come back because the machine wakes up", async () => {
  scale().state.connected = false;
  mock.advance(seconds(1));
  await request(mock, "PUT", "/api/v1/machine/state/sleeping");
  mock.advance(seconds(1));
  await request(mock, "PUT", "/api/v1/machine/state/idle");
  mock.advance(seconds(10));
  expect(scale().state.connected).toBe(false);
});
