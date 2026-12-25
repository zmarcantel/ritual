import type { ScaleSnapshot, ScaleStatus } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { DeviceId } from "./devices.ts";
import { createLive } from "./live.ts";

/** What the scale measures, several times a second. */
export interface ScaleReadings {
  /** In grams. Below 0 when something was taken off since it was tared. */
  readonly weight: number;
  /** How fast it's getting heavier, in g/s. Most scales can't tell, so Decaid works it out. */
  readonly flow: number;
  /** In percent. `undefined` if the scale doesn't say. Some only say so when they connect. */
  readonly battery: number | undefined;
}

/** The scale under the cup. When it comes back after being gone, it's a new one. */
export interface Scale {
  readonly id: DeviceId;
  /** `undefined` when the scale has gone quiet, so that an old weight never looks live. */
  readonly readings: ScaleReadings | undefined;
  /** Makes what's on it now count as nothing. */
  tare(): Promise<CommandResult>;
}

/**
 * After this long without a message, the last one no longer counts. It's longer than for the machine, because a scale can
 * be slow with nothing going on: Decaid itself gives some of them 5 seconds before it takes them for gone.
 */
export const SCALE_QUIET_AFTER_MS = 6_000;
/** A tare has worked when the scale is this close to 0, in grams. Coffee may already be dripping in. */
const NEARLY_NOTHING = 1;

export function createScale(transport: Transport, id: DeviceId): Scale & { close(): void } {
  const live = createLive<ScaleReadings>(SCALE_QUIET_AFTER_MS);

  const channel = transport.subscribe("ws/v1/scale/snapshot", {
    onMessage(message) {
      if (isStatus(message)) {
        // This comes a moment before it's gone from the list of devices.
        if (message.status === "disconnected") live.forget();
        return;
      }
      const readings = toScaleReadings(message);
      if (readings) live.receive(readings);
      else console.error("Decaid sent an incomplete weight:", message);
    },
  });

  return {
    id,
    get readings() {
      return live.latest;
    },
    async tare() {
      const answer = await transport.request("PUT /api/v1/scale/tare");
      return whyNot(answer) ?? live.confirm(({ weight }) => Math.abs(weight) < NEARLY_NOTHING);
    },
    close() {
      channel.close();
      live.close();
    },
  };
}

function isStatus(message: ScaleSnapshot | ScaleStatus): message is ScaleStatus {
  return "status" in message;
}

function toScaleReadings({ weight, weightFlow, battery }: ScaleSnapshot): ScaleReadings | undefined {
  if (typeof weight !== "number" || typeof weightFlow !== "number") return undefined;
  return { weight, flow: weightFlow, battery: battery ?? undefined };
}
