// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import type { SensorManifest } from "../../../.decaid/rest.ts";
import { listen, request } from "../server/client.ts";
import { VirtualClock } from "../server/clock.ts";
import { Deviations, unspecified, type SpecDeviation } from "./deviation.ts";
import * as known from "./deviations.ts";
import { DEFAULT_PROFILE, MockMachine } from "../devices/machine.ts";
import type { MachineState, MachineSubstate } from "../devices/machine-state.ts";
import { send, tampered } from "./outcome.ts";
import { MockSensors, type Basket } from "../devices/sensors.ts";
import { MockDecaid } from "../server/server.ts";
import type { Channel, Route } from "../server/service.ts";
import { simulate } from "../simulate.ts";
import { Spec } from "../server/spec.ts";
import { celsius, grams, millis, seconds } from "../server/units.ts";

const LIST = "GET /api/v1/sensors";
const DETAILS = "GET /api/v1/sensors/{id}";
const EXECUTE = "POST /api/v1/sensors/{id}/execute";
const READINGS = "ws/v1/sensors/{id}/snapshot";

const manifest: SensorManifest = {
  id: "basket",
  name: "SensorBasket",
  vendor: "DecentEspresso",
  dataChannels: [
    { key: "timestamp", type: "string" },
    { key: "weight", type: "number", unit: "g" },
  ],
  commands: [{ id: "tare", name: "Tare" }],
};
const realManifest = {
  name: "SensorBasket",
  vendor: "DecentEspresso",
  data: [
    { key: "timestamp", type: "string", unit: null },
    { key: "weight", type: "number", unit: "g" },
  ],
  commands: [{ id: "tare", name: "Tare", description: null, paramsSchema: null, resultsSchema: null }],
};
const values = { temperature: 93, pressure: 9, weight: null, weightFlow: 2 };
const reading = { id: "basket", timestamp: "2026-01-01T08:00:00.000Z", values };

const machineSnapshot = { timestamp: reading.timestamp, state: { state: "idle", substate: "idle" }, flow: 0 };
const shotEvent = {
  event: "state",
  timestamp: reading.timestamp,
  state: "idle",
  scaleConnected: true,
  scaleLost: false,
  machineHasAutonomousSAW: false,
};
const noMachine = { error: "DeviceNotConnectedException: machine not connected" };
const broken = (state: MachineState, substate: MachineSubstate) => ({
  ...new MockMachine(new VirtualClock(() => {})).readings,
  state: { state, substate },
});

interface Example {
  readonly deviation: SpecDeviation;
  readonly endpoint: Route | Channel;
  /** What the service sends, and what Decaid does. */
  readonly sent: Parameters<Deviations["toReal"]>[1];
  readonly real: { readonly status?: number; readonly body: unknown };
  /** Its schema allows what Decaid sends, so nothing tells us when this is fixed. */
  readonly specOnlySaysSoInWords?: boolean;
}
const grinder = { id: "one", model: "Niche Zero", archived: false, settingType: "numeric" };
const TIMES = { createdAt: reading.timestamp, updatedAt: reading.timestamp };
const LOCAL_TIMES = { createdAt: "2026-01-01T18:30:00.000", updatedAt: "2026-01-01T18:30:00.000" };
const bean = { id: "a", roaster: "Harbor", name: "Kieni", decaf: false, archived: false };
const bag = { id: "b", beanId: "a", frozen: false, archived: false };
const examples: Example[] = [
  {
    deviation: known.coffeeTimesAreLocal,
    endpoint: "GET /api/v1/beans",
    sent: { status: 200, body: [{ ...bean, ...TIMES }] },
    real: { status: 200, body: [{ ...bean, ...LOCAL_TIMES }] },
  },
  {
    deviation: known.bagTimesAreLocal,
    endpoint: "GET /api/v1/bean-batches",
    sent: { status: 200, body: [{ ...bag, ...TIMES, roastDate: reading.timestamp }] },
    real: { status: 200, body: [{ ...bag, ...LOCAL_TIMES, roastDate: reading.timestamp }] },
  },
  {
    deviation: known.grinderRecordTimesAreLocal,
    endpoint: "GET /api/v1/grinders",
    sent: { status: 200, body: [{ ...grinder, createdAt: reading.timestamp, updatedAt: reading.timestamp }] },
    real: {
      status: 200,
      body: [{ ...grinder, createdAt: "2026-01-01T18:30:00.000", updatedAt: "2026-01-01T18:30:00.000" }],
    },
  },
  {
    deviation: known.sensorsAreDescribedDifferently,
    endpoint: LIST,
    sent: { status: 200, body: [{ name: "SensorBasket", info: manifest }] },
    real: { status: 200, body: [{ id: "basket", info: realManifest }] },
  },
  {
    deviation: known.sensorsAreDescribedDifferently,
    endpoint: DETAILS,
    sent: { status: 200, body: manifest },
    real: { status: 200, body: realManifest },
  },
  {
    deviation: known.sensorReadingIsBare,
    endpoint: READINGS,
    sent: { body: reading },
    real: { body: { timestamp: reading.timestamp, ...values } },
  },
  {
    deviation: known.sensorTimesAreLocal,
    endpoint: READINGS,
    sent: { body: reading },
    // Tests run as if in Adelaide, which is 10.5 hours ahead in January.
    real: { body: { ...reading, timestamp: "2026-01-01T18:30:00.000" } },
  },
  {
    deviation: known.sensorCommandHasNoTime,
    endpoint: EXECUTE,
    sent: { status: 200, body: { timestamp: reading.timestamp, result: { status: "ok" } } },
    real: { status: 200, body: { status: "ok", result: { status: "ok" } } },
  },
  ...[DETAILS, EXECUTE].map((endpoint) => ({
    deviation: known.unknownSensorSaysSo,
    endpoint: endpoint as Route,
    sent: { status: 404, body: undefined },
    real: { status: 404, body: { error: "Sensor not found: a%2Fb" } },
  })),
  {
    deviation: known.unknownSensorsChannel,
    endpoint: READINGS,
    sent: { unspecified: unspecified(known.unknownSensorsChannel) },
    real: { body: { error: "not found" } },
  },
  {
    deviation: known.sensorCommandFailed,
    endpoint: EXECUTE,
    sent: { unspecified: unspecified(known.sensorCommandFailed, "no answer") },
    real: { status: 500, body: { status: "error", message: "no answer" } },
  },
  ...(["GET /api/v1/machine/state", "ws/v1/machine/snapshot"] as const).map((endpoint) => ({
    deviation: known.machineTimesAreLocal,
    endpoint,
    sent: { ...(endpoint.startsWith("GET") ? { status: 200 } : {}), body: machineSnapshot },
    real: {
      ...(endpoint.startsWith("GET") ? { status: 200 } : {}),
      body: { ...machineSnapshot, timestamp: "2026-01-01T18:30:00.000" },
    },
  })),
  {
    deviation: known.shotTimesAreLocal,
    endpoint: "ws/v1/machine/shotState",
    specOnlySaysSoInWords: true,
    sent: { body: shotEvent },
    real: { body: { ...shotEvent, timestamp: "2026-01-01T18:30:00.000" } },
  },
  ...(
    [
      "PUT /api/v1/machine/state/{newState}",
      "POST /api/v1/machine/profile",
      "POST /api/v1/machine/shotSettings",
      "PUT /api/v1/scale/tare",
      "PUT /api/v1/scales/{id}/tare",
      "PUT /api/v1/scale/timer/start",
      "PUT /api/v1/scale/timer/stop",
      "PUT /api/v1/scale/timer/reset",
      "POST /api/v1/settings",
    ] as const
  ).map((endpoint) => ({
    deviation: known.commandsAnswerNull,
    endpoint,
    sent: { status: 200, body: undefined },
    real: { status: 200, body: null },
  })),
  ...known.noMachine.covers.map((endpoint) => ({
    deviation: known.noMachine,
    endpoint,
    sent: { unspecified: unspecified(known.noMachine) },
    real: { status: 500, body: noMachine },
  })),
  ...(
    ["POST /api/v1/machine/profile", "POST /api/v1/machine/shotSettings", "GET /api/v1/machine/waterLevels"] as const
  ).map((endpoint) => ({
    deviation: known.noMachineSaysSo,
    endpoint,
    sent: { status: 500, body: undefined },
    real: { status: 500, body: noMachine },
  })),
  {
    deviation: known.unlistedStateOnChannel,
    endpoint: "ws/v1/machine/snapshot",
    sent: { unspecified: unspecified(known.unlistedStateOnChannel, broken("error", "errorNoAC")) },
    real: { body: broken("error", "errorNoAC") },
  },
  {
    deviation: known.unlistedStateInRest,
    endpoint: "GET /api/v1/machine/state",
    sent: { unspecified: unspecified(known.unlistedStateInRest, broken("schedIdle", "idle")) },
    real: { status: 200, body: broken("schedIdle", "idle") },
  },
  ...(["GET /api/v1/machine/state", "ws/v1/machine/snapshot"] as const).map((endpoint) => {
    const status = endpoint.startsWith("GET") ? { status: 200 } : {};
    const substate = "preparingForShot";
    return {
      deviation: known.heatingLooksIdle,
      endpoint,
      sent: { ...status, body: { ...machineSnapshot, state: { state: "heating", substate } } },
      real: { ...status, body: { ...machineSnapshot, state: { state: "idle", substate } } },
      specOnlySaysSoInWords: true,
    };
  }),
  {
    deviation: known.scaleTimesAreLocal,
    endpoint: "ws/v1/scale/snapshot",
    sent: { body: { timestamp: reading.timestamp, weight: 18 } },
    real: { body: { timestamp: "2026-01-01T18:30:00.000", weight: 18 } },
  },
  {
    deviation: known.scaleTimesAreLocal,
    endpoint: "ws/v1/scales/{id}/snapshot",
    sent: { body: { timestamp: reading.timestamp, weight: 18, batteryLevel: null, timerValue: null, flow: null } },
    real: {
      body: { timestamp: "2026-01-01T18:30:00.000", weight: 18, batteryLevel: null, timerValue: null, flow: null },
    },
  },
  {
    deviation: known.noScaleSaysSo,
    endpoint: "GET /api/v1/scale/info",
    sent: { status: 503, body: undefined },
    real: { status: 503, body: { error: "No scale connected" } },
  },
  {
    deviation: known.unknownScaleSaysSo,
    endpoint: "PUT /api/v1/scales/{id}/tare",
    sent: { status: 404, body: undefined },
    real: { status: 404, body: { error: "Scale not found: a/b" } },
  },
  {
    deviation: known.unknownScalesChannel,
    endpoint: "ws/v1/scales/{id}/snapshot",
    sent: { unspecified: unspecified(known.unknownScalesChannel, "a/b") },
    real: { body: { error: "Scale not found: a/b" } },
  },
  ...(["GET /api/v1/workflow", "PUT /api/v1/workflow"] as const).map((endpoint) => ({
    deviation: known.workflowHasMore,
    endpoint,
    sent: { status: 200, body: { name: "Mine", profile: DEFAULT_PROFILE } },
    real: {
      status: 200,
      body: {
        id: expect.any(String),
        name: "Mine",
        profile: {
          steps: [
            { limiter: null, weight: null },
            { exit: null, limiter: null, weight: null },
          ],
        },
      },
    },
  })),
];

const spec = await Spec.load();
/** Throws if the spec doesn't allow it. */
function checkSpec(endpoint: Route | Channel, { status, body }: Example["real"]) {
  if (status === undefined) spec.checkPush(endpoint as Channel, body);
  else spec.checkReply(endpoint as Route, status, body);
}

test.for(examples)(
  "Decaid deviates on $endpoint: $deviation.report.summary",
  ({ deviation, endpoint, sent, real, specOnlySaysSoInWords = false }) => {
    if (!sent.unspecified) checkSpec(endpoint, { status: undefined, ...sent } as Example["real"]);
    const whatDecaidSends = new Deviations([deviation], []).toReal(endpoint, sent, { id: "a/b" });
    expect(whatDecaidSends).toMatchObject(real);
    if (specOnlySaysSoInWords) return;
    // If this fails, the spec now agrees with Decaid, and the deviation can go.
    expect(() => checkSpec(endpoint, { ...real, body: whatDecaidSends.body })).toThrow("spec");
  },
);

test("every deviation is on, and has an example", () => {
  const all = Object.values<unknown>(known).filter((each) => each instanceof Object && "report" in each);
  expect(new Set(known.DEVIATIONS)).toEqual(new Set(all));
  expect(new Set(examples.map(({ deviation }) => deviation))).toEqual(new Set(all));
});

let mock: MockDecaid;
let sensors: MockSensors;
let basket: Basket;
async function start(options?: Parameters<typeof MockDecaid.start>[0]) {
  mock = await MockDecaid.start(options);
  const added = mock.add(new MockSensors(mock.clock));
  sensors = added.service;
  basket = sensors.addBasket("basket");
  basket.temperature = celsius(93);
  return added;
}
beforeEach(async () => {
  await start();
});
afterEach(() => mock.close());

const bareReading = {
  timestamp: "2026-01-01T18:30:00.300",
  temperature: 93,
  pressure: null,
  weight: null,
  weightFlow: null,
};

test("the mock does what Decaid does, and two deviations can change one message", async () => {
  const { received } = await listen(mock, "ws/v1/sensors/basket/snapshot");
  mock.advance(millis(300));
  expect(await received()).toEqual([bareReading]);
  expect(await request(mock, "GET", "/api/v1/sensors")).toMatchObject({
    body: [{ id: "basket", info: { vendor: "DecentEspresso" } }],
  });
});

test("an unknown sensor's channel says so, and is closed on purpose", async () => {
  const { messages, closed } = await listen(mock, "ws/v1/sensors/other/snapshot");
  expect(await closed).toBe(1005);
  expect(messages).toEqual([{ error: "not found" }]);
});

test("an unknown sensor's id is repeated as it was in the address", async () => {
  expect(await request(mock, "GET", "/api/v1/sensors/a%2Fb")).toEqual({
    status: 404,
    body: { error: "Sensor not found: a%2Fb" },
  });
});

test("a command can fail", async () => {
  basket.failure = "no answer";
  expect(await request(mock, "POST", "/api/v1/sensors/basket/execute", { commandId: "tare" })).toEqual({
    status: 500,
    body: { status: "error", message: "no answer" },
  });
});

test("one can be turned off", async () => {
  await mock.close();
  await start({ without: [known.sensorReadingIsBare] });
  const { received } = await listen(mock, "ws/v1/sensors/basket/snapshot");
  mock.advance(millis(300));
  expect(await received()).toMatchObject([
    { id: "basket", timestamp: bareReading.timestamp, values: { temperature: 93 } },
  ]);
});

test("a fault is given what the spec says, and tampering what Decaid sends", async () => {
  await mock.close();
  const added = await start();
  added.use(() => ({
    onPush: (push) => {
      if (push.unspecified) return send(push);
      return send({ ...push, body: { ...push.body, values: { ...push.body.values, weight: 5 } } });
    },
  }));
  const { received } = await listen(mock, "ws/v1/sensors/basket/snapshot");
  mock.advance(millis(300));
  expect(await received()).toEqual([{ ...bareReading, weight: 5 }]);

  added.use(() => ({ onPush: () => tampered((body) => ({ ...(body as object), weight: "heavy" })) }));
  mock.advance(millis(300));
  expect(await received()).toEqual([{ ...bareReading, timestamp: "2026-01-01T18:30:00.600", weight: "heavy" }]);
});

test("a fault can also have what's not in the spec", async () => {
  await mock.close();
  const added = await start();
  added.use(() => ({ onPush: (push) => send(push, { copies: 2 }) }));
  const { messages, closed } = await listen(mock, "ws/v1/sensors/other/snapshot");
  await closed;
  expect(messages).toEqual([{ error: "not found" }, { error: "not found" }]);
});

test("what the spec has nothing for fails the test if its deviation is off", async () => {
  await mock.close();
  await start({ without: [known.sensorCommandFailed] });
  basket.failure = "no answer";
  const answer = request(mock, "POST", "/api/v1/sensors/basket/execute", { commandId: "tare" });
  await expect(answer).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("The spec has nothing for what POST");
  await start();
});

test("a deviation can't change a service", async () => {
  basket.load = grams(18);
  mock.advance(millis(300));
  const { received } = await listen(mock, "ws/v1/sensors/basket/snapshot");
  expect(await received()).toMatchObject([{ weight: 18 }]);
  const again = await listen(mock, "ws/v1/sensors/basket/snapshot");
  expect(await again.received()).toMatchObject([{ weight: 18 }]);
});

test("the machine and the scale do what Decaid's do", async () => {
  await mock.close();
  mock = await MockDecaid.start();
  const { machine, scale } = simulate(mock, { groupHeadController: false });
  const snapshots = await listen(mock, "ws/v1/machine/snapshot");
  expect(await snapshots.received()).toMatchObject([{ timestamp: "2026-01-01T18:30:00.000", flow: 0 }]);
  expect(await request(mock, "PUT", "/api/v1/machine/state/espresso")).toEqual({ status: 200, body: null });
  expect(await request(mock, "PUT", "/api/v1/scale/tare")).toEqual({ status: 200, body: null });

  await request(mock, "PUT", "/api/v1/machine/state/idle");
  mock.advance(seconds(1));
  await snapshots.received();
  machine.service.state.groupTemperature = celsius(20);
  const heating = { state: { state: "idle", substate: "preparingForShot" } };
  mock.advance(millis(500));
  expect(await snapshots.received()).toMatchObject([heating]);
  expect(await request(mock, "GET", "/api/v1/machine/state")).toMatchObject({ body: heating });

  machine.service.state.activity = { type: "other", status: { state: "error", substate: "errorNoAC" } };
  mock.advance(millis(500));
  expect(await snapshots.received()).toMatchObject([{ state: { state: "error", substate: "errorNoAC" } }]);
  expect(await request(mock, "GET", "/api/v1/machine/state")).toMatchObject({
    status: 200,
    body: { state: { substate: "errorNoAC" } },
  });
  machine.service.state.activity = { type: "other", status: { state: "schedIdle", substate: "idle" } };
  expect(await request(mock, "GET", "/api/v1/machine/state")).toMatchObject({
    body: { state: { state: "schedIdle" } },
  });
  mock.advance(millis(500));
  expect(await snapshots.received()).toMatchObject([{ state: { state: "schedIdle", substate: "idle" } }]);

  machine.service.state.connected = false;
  for (const path of ["info", "state", "capabilities", "waterLevels"]) {
    expect(await request(mock, "GET", `/api/v1/machine/${path}`)).toEqual({ status: 500, body: noMachine });
  }
  for (const path of ["profile", "shotSettings"]) {
    const body = path === "profile" ? DEFAULT_PROFILE : {};
    expect(await request(mock, "POST", `/api/v1/machine/${path}`, body)).toEqual({ status: 500, body: noMachine });
  }
  expect(await request(mock, "PUT", "/api/v1/machine/state/idle")).toEqual({ status: 500, body: noMachine });

  const unknown = await listen(mock, "ws/v1/scales/other/snapshot");
  expect(await unknown.closed).toBe(1005);
  expect(unknown.messages).toEqual([{ error: "Scale not found: other" }]);
  scale.service.state.connected = false;
  expect(await request(mock, "GET", "/api/v1/scale/info")).toMatchObject({ body: { error: "No scale connected" } });
});
