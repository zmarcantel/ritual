import type { CommandDescriptor, DataChannel, SensorManifest } from "../.decaid/rest.ts";
import { gap, localTimes, reshaped, unreported, type SpecDeviation } from "./deviation.ts";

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

/** lib/src/models/device/impl/sensor/sensor_basket.dart. Other kinds of sensor each need a schema too. */
const measured = { type: ["number", "null"] };
const basketReading = object({
  timestamp: { type: "string", format: "date-time" },
  temperature: measured,
  pressure: measured,
  weight: measured,
  weightFlow: measured,
});

export const sensorReadingIsBare = reshaped({
  report: unreported(
    "A sensor's readings lack the spec's `id`, and have their values beside `timestamp`, not in `values`",
  ),
  pushes: {
    "ws/v1/sensors/{id}/snapshot": {
      change: ({ timestamp, values }) => ({ timestamp, ...values }),
      schema: basketReading,
    },
  },
});

export const sensorTimesAreLocal = localTimes({
  report: unreported("The time of a sensor's reading is local, without a time zone"),
  covers: ["ws/v1/sensors/{id}/snapshot"],
});

export const sensorCommandHasNoTime = reshaped({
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
  report: unreported("The 404 for an unknown sensor has a body, which the spec doesn't mention"),
  replies: {
    "GET /api/v1/sensors/{id}": { 404: notFound },
    "POST /api/v1/sensors/{id}/execute": { 404: notFound },
  },
});

export const unknownSensorsChannel = gap({
  report: unreported("The channel of an unknown sensor sends an error, which the spec only mentions in words"),
  covers: ["ws/v1/sensors/{id}/snapshot"],
  change: () => ({ error: "not found" }),
  schema: object({ error: text }),
  thenClose: true,
});

export const sensorCommandFailed = gap({
  report: unreported("A sensor's command that fails answers 500, which isn't in the spec"),
  covers: ["POST /api/v1/sensors/{id}/execute"],
  change: (message: string) => ({ status: "error", message }),
  schema: object({ status: { const: "error" }, message: text }),
  status: 500,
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
];
