// How to see each deviation on a real Decaid with simulated devices. The specs next to this do it.

import { Ajv2019 } from "ajv/dist/2019.js";
import formats from "ajv-formats";
import type { SpecDeviation } from "../mock/faults/deviation.ts";
import * as known from "../mock/faults/deviations.ts";
import { DEFAULT_PROFILE } from "../mock/devices/machine.ts";
import type { Channel, Route } from "../mock/server/service.ts";
import { Spec } from "../mock/server/spec.ts";
import { ask, hear, request, type Reply } from "./decaid.ts";

type Seen = { readonly route: Route; readonly reply: Reply } | { readonly channel: Channel; readonly message: unknown };

interface Sighting {
  readonly name: string;
  readonly deviation: SpecDeviation;
  /** Whether it takes having no machine and no scale. */
  readonly withoutDevices?: true;
  readonly look: () => Promise<Seen>;
  /** The simulated device sends something else than a real one, so only what the spec says about it is checked. */
  readonly hasOtherShape?: true;
}

/** Sends a request. `path` is the route's, with the names in it filled in. */
const reply = async (route: Route, path: string, body?: unknown): Promise<Seen> => ({
  route,
  reply: await request(route.split(" ")[0]!, path, body),
});
const message = async (channel: Channel, path: string = channel): Promise<Seen> => ({
  channel,
  message: await hear(path, (each: object) => !("status" in each)),
});
/** Puts the simulated machine in a state for as long as it takes to look. */
async function inState(state: string, look: () => Promise<Seen>): Promise<Seen> {
  await ask("PUT", `/machine/state/${state}`);
  try {
    return await look();
  } finally {
    await ask("PUT", "/machine/state/idle");
  }
}
type Snapshot = { readonly state: { readonly state: string } };

export const SIGHTINGS: readonly Sighting[] = [
  {
    name: "noMachine",
    deviation: known.noMachine,
    withoutDevices: true,
    look: () => reply("GET /api/v1/machine/state", "/machine/state"),
  },
  {
    name: "noMachineSaysSo",
    deviation: known.noMachineSaysSo,
    withoutDevices: true,
    look: () => reply("GET /api/v1/machine/waterLevels", "/machine/waterLevels"),
  },
  {
    name: "noScaleSaysSo",
    deviation: known.noScaleSaysSo,
    withoutDevices: true,
    look: () => reply("GET /api/v1/scale/info", "/scale/info"),
  },
  {
    name: "sensorsAreDescribedDifferently",
    deviation: known.sensorsAreDescribedDifferently,
    look: () => reply("GET /api/v1/sensors", "/sensors"),
  },
  {
    name: "sensorReadingIsBare",
    deviation: known.sensorReadingIsBare,
    look: () => message("ws/v1/sensors/{id}/snapshot", "ws/v1/sensors/mockDebugPort/snapshot"),
    hasOtherShape: true,
  },
  {
    name: "sensorCommandHasNoTime",
    deviation: known.sensorCommandHasNoTime,
    look: () => reply("POST /api/v1/sensors/{id}/execute", "/sensors/mockSensorBasket/execute", { commandId: "tare" }),
  },
  {
    name: "unknownSensorSaysSo",
    deviation: known.unknownSensorSaysSo,
    look: () => reply("GET /api/v1/sensors/{id}", "/sensors/a%2Fb"),
  },
  {
    name: "unknownSensorsChannel",
    deviation: known.unknownSensorsChannel,
    look: () => message("ws/v1/sensors/{id}/snapshot", "ws/v1/sensors/a%2Fb/snapshot"),
  },
  {
    name: "sensorCommandFailed",
    deviation: known.sensorCommandFailed,
    look: () => reply("POST /api/v1/sensors/{id}/execute", "/sensors/mockDebugPort/execute", { commandId: "none" }),
  },
  {
    name: "machineTimesAreLocal",
    deviation: known.machineTimesAreLocal,
    look: () => message("ws/v1/machine/snapshot"),
  },
  {
    name: "shotTimesAreLocal",
    deviation: known.shotTimesAreLocal,
    look: () => message("ws/v1/machine/shotState"),
  },
  {
    name: "commandsAnswerNull",
    deviation: known.commandsAnswerNull,
    look: () => reply("PUT /api/v1/scale/tare", "/scale/tare"),
  },
  {
    name: "unlistedStateOnChannel",
    deviation: known.unlistedStateOnChannel,
    look: () =>
      inState("schedIdle", async () => ({
        channel: "ws/v1/machine/snapshot",
        message: await hear<Snapshot>("ws/v1/machine/snapshot", ({ state }) => state.state === "schedIdle"),
      })),
  },
  {
    name: "unlistedStateInRest",
    deviation: known.unlistedStateInRest,
    look: () =>
      inState("schedIdle", async () => {
        // The machine takes a moment to change.
        await hear<Snapshot>("ws/v1/machine/snapshot", ({ state }) => state.state === "schedIdle");
        return reply("GET /api/v1/machine/state", "/machine/state");
      }),
  },
  {
    name: "scaleTimesAreLocal",
    deviation: known.scaleTimesAreLocal,
    look: () => message("ws/v1/scale/snapshot"),
  },
  {
    name: "unknownScaleSaysSo",
    deviation: known.unknownScaleSaysSo,
    look: () => reply("PUT /api/v1/scales/{id}/tare", "/scales/a%2Fb/tare"),
  },
  {
    name: "unknownScalesChannel",
    deviation: known.unknownScalesChannel,
    look: () => message("ws/v1/scales/{id}/snapshot", "ws/v1/scales/a%2Fb/snapshot"),
  },
  {
    name: "workflowHasMore",
    deviation: known.workflowHasMore,
    look: () => reply("PUT /api/v1/workflow", "/workflow", { profile: DEFAULT_PROFILE }),
  },
  {
    name: "grinderRecordTimesAreLocal",
    deviation: known.grinderRecordTimesAreLocal,
    async look() {
      const { id } = await ask<{ id: string }>("POST", "/grinders", { model: "Ritual's test" });
      try {
        return await reply("GET /api/v1/grinders", "/grinders");
      } finally {
        await ask("DELETE", `/grinders/${id}`);
      }
    },
  },
  {
    name: "coffeeTimesAreLocal",
    deviation: known.coffeeTimesAreLocal,
    look: () => withCoffee(() => reply("GET /api/v1/beans", "/beans")),
  },
  {
    name: "bagTimesAreLocal",
    deviation: known.bagTimesAreLocal,
    look: () => withCoffee(() => reply("GET /api/v1/bean-batches", "/bean-batches")),
  },
];

async function withCoffee(look: () => ReturnType<typeof reply>) {
  const { id } = await ask<{ id: string }>("POST", "/beans", { roaster: "Ritual", name: "Ritual's test" });
  try {
    await ask("POST", `/beans/${id}/batches`, { weight: 250, roastDate: "2026-12-14T12:00:00.000Z" });
    return await look();
  } finally {
    // Its bags go with it.
    await ask("DELETE", `/beans/${id}`);
  }
}

const spec = await Spec.load();
const ajv = new Ajv2019({ strict: true, strictNumbers: true, allErrors: true, allowUnionTypes: true });
formats.default(ajv);

/** What's wrong with how Decaid did it: either it no longer deviates, or it does in another way. */
export function problemWith({ deviation, hasOtherShape }: Sighting, seen: Seen): string | undefined {
  const real = "reply" in seen ? seen.reply.body : seen.message;
  if (deviation.type === "localTimes") {
    const { timestamp } = real as { timestamp: string };
    return /T[\d:.]+$/.test(timestamp) ? undefined : `The time isn't local any more: ${timestamp}`;
  }

  // Being local is a deviation of its own.
  const body = withZone(real);
  try {
    if ("reply" in seen) spec.checkReply(seen.route, seen.reply.status, body);
    else spec.checkPush(seen.channel, body);
    return "It now does what its spec says, so this deviation can go.";
  } catch (error) {
    if (!(error instanceof Error && error.message.includes("spec"))) throw error;
  }
  if (hasOtherShape) return undefined;
  const check = ajv.compile(schemaOf(deviation, seen));
  return check(body) ? undefined : `It deviates in another way: ${ajv.errorsText(check.errors)}`;
}

function schemaOf(deviation: Exclude<SpecDeviation, { type: "localTimes" }>, seen: Seen): object {
  if (deviation.type === "gap") return deviation.schema;
  const { replies, pushes } = deviation as {
    replies?: Record<string, Record<number, { schema: object }>>;
    pushes?: Record<string, { schema: object }>;
  };
  const shape = "reply" in seen ? replies?.[seen.route]?.[seen.reply.status] : pushes?.[seen.channel];
  if (!shape) throw new Error("This deviation says nothing about what was seen.");
  return shape.schema;
}

function withZone(body: unknown): unknown {
  if (typeof body !== "object" || body === null || !("timestamp" in body)) return body;
  const timestamp = String(body.timestamp);
  return { ...body, timestamp: timestamp.endsWith("Z") ? timestamp : `${timestamp}Z` };
}
