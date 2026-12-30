import { createSignal } from "solid-js";
import type { ScaleSnapshot, ScaleStatus } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { ScaleId } from "./devices.ts";
import { keepAsking } from "./keep-asking.ts";
import { createLive } from "./live.ts";
import { timeOf } from "./time-of.ts";
import { textOf } from "./text-of.ts";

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
  readonly id: ScaleId;
  /** `undefined` until it has said. Many never do. */
  readonly firmware: string | undefined;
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

/** What there is to hear about a scale, as it comes. */
export interface ScaleListener {
  /** `at` is when Decaid heard it from the scale, in milliseconds. */
  onReadings(readings: ScaleReadings, at: number): void;
  /** Decaid isn't connected to it any more. This comes a moment before it's gone from the list of devices. */
  onGone(): void;
}

/**
 * Listens to whichever scale is under the cup. It stays open while there's none, so that one that comes back during a shot
 * is heard at once.
 */
export function listenToScale(transport: Transport, listener: ScaleListener) {
  return transport.subscribe("ws/v1/scale/snapshot", {
    onMessage(message) {
      if (isStatus(message)) {
        if (message.status === "disconnected") listener.onGone();
        return;
      }
      const readings = toScaleReadings(message);
      if (readings) listener.onReadings(readings, timeOf(message.timestamp));
      else console.error("Decaid sent an incomplete weight:", message);
    },
  });
}

/** `receive` is for each reading that it sends. It only zeroes once `untilAllowed` is over. */
export function createScale(transport: Transport, id: ScaleId, untilAllowed?: () => Promise<void>) {
  const live = createLive<ScaleReadings>(SCALE_QUIET_AFTER_MS);
  const [firmware, setFirmware] = createSignal<string>();
  const stopAsking = keepAsking(
    () => askFirmware(transport),
    (answer) => setFirmware(answer.firmware),
  );

  return {
    id,
    get firmware() {
      return firmware();
    },
    get readings() {
      return live.latest;
    },
    async tare(): Promise<CommandResult> {
      if (untilAllowed) await untilAllowed();
      const answer = await transport.request("PUT /api/v1/scale/tare");
      return whyNot(answer) ?? live.confirm(({ weight }) => Math.abs(weight) < NEARLY_NOTHING);
    },
    receive: (readings: ScaleReadings) => live.receive(readings),
    forget: () => live.forget(),
    close() {
      live.close();
      stopAsking();
    },
  } satisfies Scale & Record<string, unknown>;
}

async function askFirmware(transport: Transport): Promise<{ readonly firmware: string | undefined } | undefined> {
  const answer = await transport.request("GET /api/v1/scale/info");
  // An answer without it is an answer too: this scale doesn't say.
  return answer.type === "ok" ? { firmware: textOf(answer.body?.firmwareVersion) } : undefined;
}

function isStatus(message: ScaleSnapshot | ScaleStatus): message is ScaleStatus {
  return "status" in message;
}

function toScaleReadings({ weight, weightFlow, battery }: ScaleSnapshot): ScaleReadings | undefined {
  if (typeof weight !== "number" || typeof weightFlow !== "number") return undefined;
  return { weight, flow: weightFlow, battery: battery ?? undefined };
}
