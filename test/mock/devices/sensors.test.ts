// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import { listen, request } from "../server/client.ts";
import { MockSensors, type Basket } from "./sensors.ts";
import { MockDecaid } from "../server/server.ts";
import { bar, celsius, grams, gramsPerSecond, millis } from "../server/units.ts";

const SENSORS = "/api/v1/sensors";
const READINGS = "ws/v1/sensors/basket/snapshot";

let mock: MockDecaid;
let sensors: MockSensors;
let basket: Basket;
beforeEach(async () => {
  // As in Decaid's spec. What it really sends is in deviations.test.ts.
  mock = await MockDecaid.start({ deviations: [] });
  sensors = mock.add(new MockSensors(mock.clock)).service;
  basket = sensors.addBasket("basket");
});
afterEach(() => mock.close());

test("reports what it measures", async () => {
  Object.assign(basket, {
    temperature: celsius(93),
    pressure: bar(9),
    load: grams(18),
    weightFlow: gramsPerSecond(2),
  });
  const { received } = await listen(mock, READINGS);
  mock.advance(millis(300));
  expect(await received()).toEqual([
    {
      id: "basket",
      timestamp: "2026-01-01T08:00:00.300Z",
      values: { temperature: 93, pressure: 9, weight: 18, weightFlow: 2 },
    },
  ]);
  mock.advance(millis(600));
  expect(await received()).toHaveLength(2);
});

test("a reading that couldn't be made out is null", async () => {
  basket.temperature = celsius(93);
  const { received } = await listen(mock, READINGS);
  mock.advance(millis(300));
  expect(await received()).toMatchObject([
    { values: { temperature: 93, pressure: null, weight: null, weightFlow: null } },
  ]);
});

test("a new listener gets the last reading again", async () => {
  expect(await (await listen(mock, READINGS)).received()).toEqual([]);
  basket.temperature = celsius(90);
  mock.advance(millis(300));
  basket.temperature = celsius(95);
  const { received } = await listen(mock, READINGS);
  expect(await received()).toMatchObject([{ values: { temperature: 90 } }]);
});

test("can be tared", async () => {
  const { received } = await listen(mock, READINGS);
  basket.load = grams(18);
  expect(await request(mock, "POST", `${SENSORS}/basket/execute`, { commandId: "tare" })).toEqual({
    status: 200,
    body: { timestamp: "2026-01-01T08:00:00.000Z", result: { status: "ok" } },
  });
  mock.advance(millis(300));
  basket.load = grams(20);
  mock.advance(millis(300));
  expect(await received()).toMatchObject([{ values: { weight: 0 } }, { values: { weight: 2 } }]);
});

test("ignores a command it doesn't know", async () => {
  basket.load = grams(18);
  const answer = await request(mock, "POST", `${SENSORS}/basket/execute`, { commandId: "dance" });
  expect(answer).toMatchObject({ status: 200, body: { result: {} } });
  expect(basket.weight).toBe(18);
});

test("lists the sensors there are, and says what each can do", async () => {
  const other = "usb-2e8a-a:1";
  sensors.addBasket(other);
  const { body } = await request(mock, "GET", SENSORS);
  expect(body).toMatchObject([
    { name: "SensorBasket", info: { id: "basket" } },
    { name: "SensorBasket", info: { id: other } },
  ]);

  const details = await request(mock, "GET", `${SENSORS}/${encodeURIComponent(other)}`);
  expect(details).toMatchObject({
    status: 200,
    body: { id: other, vendor: "DecentEspresso", commands: [{ id: "tare" }] },
  });
});

test("each sensor has its own readings", async () => {
  const other = sensors.addBasket("other");
  basket.temperature = celsius(90);
  other.temperature = celsius(20);
  const { received } = await listen(mock, "ws/v1/sensors/other/snapshot");
  mock.advance(millis(300));
  expect(await received()).toMatchObject([{ id: "other", values: { temperature: 20 } }]);
});

test("a sensor that isn't there answers 404, and one that's disconnected goes silent", async () => {
  const { received } = await listen(mock, READINGS);
  sensors.state.baskets.delete("basket");
  mock.advance(millis(300));
  expect(await received()).toEqual([]);
  expect(await request(mock, "GET", SENSORS)).toEqual({ status: 200, body: [] });
  expect(await request(mock, "GET", `${SENSORS}/basket`)).toEqual({ status: 404, body: undefined });
  expect(await request(mock, "POST", `${SENSORS}/basket/execute`, { commandId: "tare" })).toMatchObject({
    status: 404,
  });
});
