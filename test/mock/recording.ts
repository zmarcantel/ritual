// What a real Decaid sent, and when, so that the mock can send it again.

import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { WebSocket } from "ws";
import type { DeviceInfo, DevicesState } from "../../.decaid/websocket-schemas.ts";
import type { Channel } from "./server/service.ts";
import { toText } from "./server/text.ts";

/** The channels that are recorded: those that Ritual listens to, but for sensors, which each have their own. */
export type RecordedChannel = Extract<
  Channel,
  | "ws/v1/devices"
  | "ws/v1/machine/snapshot"
  | "ws/v1/machine/waterLevels"
  | "ws/v1/machine/shotSettings"
  | "ws/v1/machine/shotState"
  | "ws/v1/scale/snapshot"
  | "ws/v1/grinder/snapshot"
  | "ws/v1/app/events"
>;

export interface RecordedMessage {
  /** In milliseconds since the start. */
  readonly at: number;
  readonly channel: RecordedChannel;
  readonly message: unknown;
}
export interface Recording {
  /** What happens in it, and with which devices. */
  readonly about: string;
  /** Decaid's version. */
  readonly decaid: string;
  readonly messages: readonly RecordedMessage[];
}

type Cleaner = (message: unknown) => unknown;
const asItIs: Cleaner = (message) => message;

/**
 * Takes out what's personal, because recordings are committed, and anyone can read them. `undefined` leaves out the whole
 * message. With a Record, a channel can't be recorded without a decision about this.
 */
export const createCleaners = (): Readonly<Record<RecordedChannel, Cleaner>> => ({
  "ws/v1/devices": createDeviceCleaner(),
  "ws/v1/machine/snapshot": asItIs,
  "ws/v1/machine/waterLevels": asItIs,
  "ws/v1/machine/shotSettings": asItIs,
  "ws/v1/machine/shotState": asItIs,
  "ws/v1/scale/snapshot": asItIs,
  "ws/v1/grinder/snapshot": asItIs,
  "ws/v1/app/events": onlyTheProfile,
});

/** An id is often a Bluetooth address, and a name can have part of a serial number in it. They become `scale 1` and so on. */
function createDeviceCleaner(): Cleaner {
  const names = new Map<string, string>();
  const clean = <Device extends Pick<DeviceInfo, "id" | "type">>(device: Device): Device => {
    const known = names.get(device.id);
    const ofSameType = [...names.values()].filter((name) => name.startsWith(`${device.type} `)).length;
    const name = known ?? `${device.type} ${ofSameType + 1}`;
    names.set(device.id, name);
    return { ...device, id: name, name };
  };
  return (message) => {
    // The same channel has the answers to commands, which are for whoever sent those.
    const { timestamp, devices, scanning } = message as Partial<DevicesState>;
    if (!devices) return undefined;
    // Not `connectionStatus`: that has more devices in it, and errors as text.
    return { timestamp, devices: devices.map(clean), scanning };
  };
}

/** The workflow also says which coffee it was, and for whom. */
const onlyTheProfile: Cleaner = (message) => {
  const { data, ...event } = message as {
    event: string;
    data?: { revision?: number; workflow?: { profile?: unknown } };
  };
  if (!event.event.startsWith("workflow.")) return undefined;
  return { ...event, data: { revision: data?.revision, workflow: { profile: data?.workflow?.profile } } };
};

/**
 * Listens to a Decaid until it's told to stop. It never sends anything, so it's safe with a real machine. `now` is the time
 * in milliseconds.
 */
export async function startRecording(host: string, now: () => number = () => performance.now()) {
  const messages: RecordedMessage[] = [];
  const cleaners = createCleaners();
  const start = now();
  const sockets = (Object.keys(cleaners) as RecordedChannel[]).map((channel) => {
    const socket = new WebSocket(`ws://${host}/${channel}`);
    socket.on("message", (data) => {
      const message = cleaners[channel](JSON.parse(toText(data)));
      if (message !== undefined) messages.push({ at: Math.round(now() - start), channel, message });
    });
    return socket;
  });
  await Promise.all(sockets.map((socket) => once(socket, "open")));

  return {
    messages: messages as readonly RecordedMessage[],
    async stop(): Promise<void> {
      await Promise.all(sockets.map(hearOut));
      for (const socket of sockets) socket.terminate();
    },
  };
}

/** Waits for what has already been sent. The answer to a ping comes after it. */
async function hearOut(socket: WebSocket): Promise<void> {
  if (socket.readyState !== socket.OPEN) return;
  await new Promise<unknown>((resolve) => {
    socket.once("pong", resolve).once("close", resolve);
    socket.ping();
  });
}

/** A line about the recording, and then one for each message, so that a change to one is easy to see. */
export function writeRecording({ messages, ...about }: Recording): string {
  return [about, ...messages].map((line) => `${JSON.stringify(line)}\n`).join("");
}

export function readRecording(text: string): Recording {
  const [about, ...messages] = text
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  return { ...about, messages };
}

/** One of those in `test/recordings/`. */
export async function loadRecording(name: string): Promise<Recording> {
  return readRecording(await readFile(join(import.meta.dirname, `../recordings/${name}.jsonl`), "utf8"));
}
