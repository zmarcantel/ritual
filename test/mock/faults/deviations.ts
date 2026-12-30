import type {
  CommandDescriptor,
  DataChannel,
  MachineSnapshot,
  SensorManifest,
  WorkflowRequest,
} from "../../../.decaid/rest.ts";
import { gap, localTimes, toLocal, reshaped, unreported, type SpecDeviation } from "./deviation.ts";
import type { MachineStatus } from "../devices/machine-state.ts";
import { realDevice, simulated } from "./recheck.ts";

// How Decaid v0.9.5 differs from its specs. The paths in the comments are in Decaid's source.

const text = { type: "string" };
const textOrNull = { type: ["string", "null"] };
/** An object with exactly these fields. */
const object = (properties: Record<string, object>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

// Sensors: lib/src/services/webserver/sensors_handler.dart

/** lib/src/models/device/sensor.dart */
const manifest = object({
  name: text,
  vendor: text,
  data: { type: "array", items: object({ key: text, type: text, unit: textOrNull }) },
  commands: {
    type: ["array", "null"],
    items: object({
      id: text,
      name: textOrNull,
      description: textOrNull,
      paramsSchema: { type: ["object", "null"] },
      resultsSchema: { type: ["object", "null"] },
    }),
  },
});
const toRealManifest = ({ name, vendor, dataChannels, commands }: SensorManifest) => ({
  name,
  vendor,
  data: dataChannels.map(({ key, type, unit }: DataChannel) => ({ key, type, unit: unit ?? null })),
  commands:
    commands?.map(({ id, name, description, paramsSchema, resultsSchema }: CommandDescriptor) => ({
      id,
      name: name ?? null,
      description: description ?? null,
      paramsSchema: paramsSchema ?? null,
      resultsSchema: resultsSchema ?? null,
    })) ?? null,
});

export const sensorsAreDescribedDifferently = reshaped({
  recheck: simulated,
  report: unreported(
    "A sensor in the list has an `id` instead of a `name`. Its manifest has no `id`, and `data` instead of `dataChannels`",
  ),
  replies: {
    "GET /api/v1/sensors": {
      200: {
        change: (sensors) => sensors.map(({ info }) => info && { id: info.id, info: toRealManifest(info) }),
        schema: { type: "array", items: object({ id: text, info: manifest }) },
      },
    },
    "GET /api/v1/sensors/{id}": { 200: { change: toRealManifest, schema: manifest } },
  },
});

/** lib/src/models/device/impl: sensor/sensor_basket.dart and bengle/bengle_milk_probe.dart. Others each need a schema too. */
const measured = { type: ["number", "null"] };
const basketReading = object({
  timestamp: { type: "string", format: "date-time" },
  temperature: measured,
  pressure: measured,
  weight: measured,
  weightFlow: measured,
});
const milkProbeReading = object({
  timestamp: { type: "string", format: "date-time" },
  temperature: { type: "number" },
});

export const sensorReadingIsBare = reshaped({
  recheck: simulated,
  report: unreported(
    "A sensor's readings lack the spec's `id`, and have their values beside `timestamp`, not in `values`",
  ),
  pushes: {
    "ws/v1/sensors/{id}/snapshot": {
      change: ({ timestamp, values }) => ({ timestamp, ...values }),
      schema: { anyOf: [basketReading, milkProbeReading] },
    },
  },
});

export const sensorTimesAreLocal = localTimes({
  recheck: realDevice({
    steps:
      "Connect a basket sensor, and listen to ws/v1/sensors/{id}/snapshot. `timestamp` should be the tablet's local time, without a zone. (The simulated one is empty.)",
    source: "lib/src/models/device/impl/sensor/sensor_basket.dart",
    last: { decaid: "v0.9.5", how: "source" },
  }),
  report: unreported("The time of a sensor's reading is local, without a time zone"),
  covers: ["ws/v1/sensors/{id}/snapshot"],
});

export const sensorCommandHasNoTime = reshaped({
  recheck: simulated,
  report: unreported("The answer to a sensor's command has a `status` instead of a `timestamp`"),
  replies: {
    "POST /api/v1/sensors/{id}/execute": {
      200: {
        change: ({ result }) => ({ status: "ok", result: result ?? null }),
        schema: object({ status: { const: "ok" }, result: { type: ["object", "null"] } }),
      },
    },
  },
});

/** Decaid repeats the id as it was in the address, still encoded. */
const notFound = {
  change: (_: unknown, { id }: { id: string }) => ({ error: `Sensor not found: ${encodeURIComponent(id)}` }),
  schema: object({ error: text }),
};
export const unknownSensorSaysSo = reshaped({
  recheck: simulated,
  report: unreported("The 404 for an unknown sensor has a body, which the spec doesn't mention"),
  replies: {
    "GET /api/v1/sensors/{id}": { 404: notFound },
    "POST /api/v1/sensors/{id}/execute": { 404: notFound },
  },
});

export const unknownSensorsChannel = gap({
  recheck: simulated,
  report: unreported("The channel of an unknown sensor sends an error, which the spec only mentions in words"),
  covers: ["ws/v1/sensors/{id}/snapshot"],
  change: () => ({ error: "not found" }),
  schema: object({ error: text }),
  thenClose: true,
});

export const sensorCommandFailed = gap({
  recheck: simulated,
  report: unreported("A sensor's command that fails answers 500, which isn't in the spec"),
  covers: ["POST /api/v1/sensors/{id}/execute"],
  change: (message: string) => ({ status: "error", message }),
  schema: object({ status: { const: "error" }, message: text }),
  status: 500,
});

// The machine: lib/src/services/webserver/de1handler.dart

export const machineTimesAreLocal = localTimes({
  recheck: simulated,
  report: unreported("The time of the machine's readings is local, without a time zone"),
  covers: ["GET /api/v1/machine/state", "ws/v1/machine/snapshot"],
});
export const shotTimesAreLocal = localTimes({
  recheck: simulated,
  report: unreported("The time of a shot's events is local, without a time zone"),
  covers: ["ws/v1/machine/shotState"],
});

const nothing = { change: () => null, schema: { type: "null" } };
export const commandsAnswerNull = reshaped({
  recheck: simulated,
  report: unreported(
    "Commands to the machine and the scale, and changing a setting, answer `null`, where the spec has no body",
  ),
  replies: {
    "PUT /api/v1/machine/state/{newState}": { 200: nothing },
    "POST /api/v1/machine/profile": { 200: nothing },
    "POST /api/v1/machine/shotSettings": { 200: nothing },
    "PUT /api/v1/scale/tare": { 200: nothing },
    "PUT /api/v1/scales/{id}/tare": { 200: nothing },
    "PUT /api/v1/scale/timer/start": { 200: nothing },
    "PUT /api/v1/scale/timer/stop": { 200: nothing },
    "PUT /api/v1/scale/timer/reset": { 200: nothing },
    "POST /api/v1/settings": { 200: nothing },
  },
});

const notConnected = {
  change: () => ({ error: "DeviceNotConnectedException: machine not connected" }),
  schema: object({ error: text }),
};
export const noMachine = gap({
  recheck: simulated,
  report: unreported("Without a machine, some of its routes answer 500, which the spec doesn't mention"),
  covers: [
    "GET /api/v1/machine/info",
    "GET /api/v1/machine/state",
    "PUT /api/v1/machine/state/{newState}",
    "GET /api/v1/machine/capabilities",
    "GET /api/v1/machine/settings",
    "GET /api/v1/machine/settings/advanced",
  ],
  status: 500,
  ...notConnected,
});
export const noMachineSaysSo = reshaped({
  recheck: simulated,
  report: unreported("Without a machine, the 500 of its other routes has a body, which the spec doesn't mention"),
  replies: {
    "POST /api/v1/machine/profile": { 500: notConnected },
    "POST /api/v1/machine/shotSettings": { 500: notConnected },
    "GET /api/v1/machine/waterLevels": { 500: notConnected },
  },
});

/** lib/src/models/device/machine.dart */
const snapshot = object({
  timestamp: { type: "string", format: "date-time" },
  state: object({ state: text, substate: text }),
  ...Object.fromEntries(
    [
      "flow",
      "pressure",
      "targetFlow",
      "targetPressure",
      "mixTemperature",
      "groupTemperature",
      "targetMixTemperature",
      "targetGroupTemperature",
      "profileFrame",
      "steamTemperature",
    ].map((name) => [name, { type: "number" }]),
  ),
});
type AnySnapshot = Omit<MachineSnapshot, "state"> & { readonly state: MachineStatus };
export const unlistedStateOnChannel = gap({
  recheck: simulated,
  report: unreported(
    "The WebSocket spec leaves out seven of the machine's states and many substates, and misspells one",
  ),
  covers: ["ws/v1/machine/snapshot"],
  change: (sent: AnySnapshot) => sent,
  schema: snapshot,
});
export const unlistedStateInRest = gap({
  recheck: simulated,
  report: unreported("The REST spec leaves out the machine's state `schedIdle`, and misspells `cleaningGroup`"),
  covers: ["GET /api/v1/machine/state"],
  status: 200,
  change: (sent: AnySnapshot) => sent,
  schema: snapshot,
});

// Blocked by R00046, which follows up on https://github.com/decentespresso/decaid/issues/1453. That issue is about Decaid's
// own status bar, which this misleads. That the specs list `heating` isn't reported yet.
const looksIdle = {
  change: ({ state, ...rest }: { readonly state?: { readonly state?: string; readonly substate?: string } }) => ({
    ...rest,
    ...(state && { state: state.state === "heating" ? { ...state, state: "idle" } : state }),
  }),
  schema: {
    type: "object",
    properties: {
      state: { type: "object", properties: { state: { type: "string", not: { enum: ["heating", "preheating"] } } } },
    },
  },
};
/** lib/src/models/device/impl/de1/de1.utils.dart, for a DE1 and a Bengle. */
export const heatingLooksIdle = reshaped({
  recheck: realDevice({
    steps:
      "Wake a cold machine. While it warms up, GET /api/v1/machine/state should say `idle` and `preparingForShot`, and never `heating`.",
    source: "lib/src/models/device/impl/de1/de1.utils.dart",
    last: { decaid: "v0.9.5", how: "source" },
  }),
  report: unreported("A machine that's heating is `idle` and `preparingForShot`, never `heating`"),
  replies: { "GET /api/v1/machine/state": { 200: looksIdle } },
  pushes: { "ws/v1/machine/snapshot": looksIdle },
});

// The scale: lib/src/services/webserver/scale_handler.dart

export const scaleTimesAreLocal = localTimes({
  recheck: simulated,
  report: unreported("The time of a scale's readings is local, without a time zone"),
  covers: ["ws/v1/scale/snapshot", "ws/v1/scales/{id}/snapshot"],
});

export const noScaleSaysSo = reshaped({
  recheck: simulated,
  report: unreported("Without a scale, the 503 of its info has a body, which the spec doesn't mention"),
  replies: {
    "GET /api/v1/scale/info": {
      503: { change: () => ({ error: "No scale connected" }), schema: object({ error: text }) },
    },
  },
});

export const unknownScaleSaysSo = reshaped({
  recheck: simulated,
  report: unreported("The 404 for an unknown scale has a body, which the spec doesn't mention"),
  replies: {
    "PUT /api/v1/scales/{id}/tare": {
      // Unlike a sensor's, this id is decoded.
      404: { change: (_, { id }) => ({ error: `Scale not found: ${id}` }), schema: object({ error: text }) },
    },
  },
});

export const unknownScalesChannel = gap({
  recheck: simulated,
  report: unreported("The channel of an unknown scale sends an error, which isn't in the spec"),
  covers: ["ws/v1/scales/{id}/snapshot"],
  change: (id: string) => ({ error: `Scale not found: ${id}` }),
  schema: object({ error: text }),
  thenClose: true,
});

// The workflow: lib/src/models/data/workflow.dart and profile.dart

/** Only checks what's different from the spec. The mock has already checked the rest. */
const workflow = {
  type: "object",
  required: ["id", "profile"],
  properties: {
    id: text,
    profile: {
      type: "object",
      required: ["steps", "target_volume", "target_weight"],
      properties: {
        target_volume: measured,
        target_weight: measured,
        steps: {
          type: "array",
          items: {
            type: "object",
            required: ["exit", "limiter", "weight"],
            properties: {
              exit: { type: ["object", "null"] },
              limiter: { type: ["object", "null"] },
              weight: measured,
            },
          },
        },
      },
    },
  },
};
const toRealWorkflow = ({ profile, ...rest }: WorkflowRequest) => ({
  id: "00000000-0000-4000-8000-000000000000",
  ...rest,
  profile: profile && {
    target_volume: null,
    target_weight: null,
    ...profile,
    steps: profile.steps.map((step) => ({ exit: null, limiter: null, weight: null, ...step })),
  },
});
export const workflowHasMore = reshaped({
  recheck: simulated,
  report: unreported("The workflow has an `id`, and its profile's steps have `null` for no `exit` or `limiter`"),
  replies: {
    "GET /api/v1/workflow": { 200: { change: toRealWorkflow, schema: workflow } },
    "PUT /api/v1/workflow": { 200: { change: toRealWorkflow, schema: workflow } },
  },
});

// Grinders: lib/src/models/data/grinder.dart

const localTime = { type: "string", pattern: "T[\\d:.]+$" };
const listWithLocalTimes = {
  type: "array",
  items: {
    type: "object",
    properties: { createdAt: localTime, updatedAt: localTime },
    required: ["createdAt", "updatedAt"],
  },
};
export const grinderRecordTimesAreLocal = reshaped({
  recheck: simulated,
  report: unreported("When a grinder was created and updated is in local time, without a time zone"),
  replies: {
    "GET /api/v1/grinders": {
      200: {
        change: (grinders) =>
          grinders.map((grinder) => ({
            ...grinder,
            createdAt: toLocal(grinder.createdAt),
            updatedAt: toLocal(grinder.updatedAt),
          })),
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: { createdAt: localTime, updatedAt: localTime },
            required: ["createdAt", "updatedAt"],
          },
        },
      },
    },
  },
});

// Coffees and bags: lib/src/models/data/bean.dart

export const coffeeTimesAreLocal = reshaped({
  recheck: simulated,
  report: unreported("When a bean was created and updated is in local time, without a time zone"),
  replies: {
    "GET /api/v1/beans": {
      200: {
        change: (beans) =>
          beans.map((bean) => ({ ...bean, createdAt: toLocal(bean.createdAt), updatedAt: toLocal(bean.updatedAt) })),
        schema: listWithLocalTimes,
      },
    },
  },
});
export const bagTimesAreLocal = reshaped({
  recheck: simulated,
  report: unreported("When a bean's batch was created and updated is in local time, without a time zone"),
  replies: {
    "GET /api/v1/bean-batches": {
      200: {
        change: (bags) =>
          bags.map((bag) => ({
            ...bag,
            createdAt: toLocal(bag.createdAt),
            updatedAt: toLocal(bag.updatedAt),
          })),
        schema: listWithLocalTimes,
      },
    },
  },
});

/** Every deviation. Each has a test in deviations.test.ts that Decaid's spec still needs it. */
export const DEVIATIONS: readonly SpecDeviation[] = [
  sensorsAreDescribedDifferently,
  sensorReadingIsBare,
  sensorTimesAreLocal,
  sensorCommandHasNoTime,
  unknownSensorSaysSo,
  unknownSensorsChannel,
  sensorCommandFailed,
  machineTimesAreLocal,
  shotTimesAreLocal,
  commandsAnswerNull,
  noMachine,
  noMachineSaysSo,
  unlistedStateOnChannel,
  unlistedStateInRest,
  heatingLooksIdle,
  scaleTimesAreLocal,
  noScaleSaysSo,
  unknownScaleSaysSo,
  unknownScalesChannel,
  workflowHasMore,
  grinderRecordTimesAreLocal,
  coffeeTimesAreLocal,
  bagTimesAreLocal,
];
