import type { DeviceInfo, DeviceInfoState, DeviceInfoType } from "../../.decaid/websocket-schemas.ts";
import type { Message } from "../decaid/api.ts";
import { isOneOf } from "./one-of.ts";

declare const isDeviceId: unique symbol;
/** Which device it is. It only ever comes from Decaid, so it's a type that a piece of text written by hand isn't. */
export type DeviceId = string & { readonly [isDeviceId]: true };

/** One of the devices that Decaid knows, there or not. */
export interface Device {
  readonly id: DeviceId;
  readonly name: string;
  /** `other` is one that we don't know, from a newer Decaid. */
  readonly type: DeviceInfoType | "other";
  readonly state: DeviceInfoState;
  /** Whether it's the one scale that Decaid uses for a shot. There can be others, such as one for weighing beans. */
  readonly isShotScale: boolean;
}

// With a Record, it doesn't compile when Decaid gets a new one and it's missing here.
const TYPES: Readonly<Record<DeviceInfoType, true>> = { machine: true, scale: true, sensor: true, grinder: true };
const STATES: Readonly<Record<DeviceInfoState, true>> = {
  discovered: true,
  connecting: true,
  connected: true,
  disconnecting: true,
  disconnected: true,
};

/** The devices in a message, or `undefined` if it isn't about that: the same channel also has the answers to commands. */
export function devicesIn(message: Message<"ws/v1/devices">): Device[] | undefined {
  if (!("devices" in message) || !Array.isArray(message.devices)) return undefined;
  return message.devices.map(({ id, name, type, state, connectionRole }: DeviceInfo) => ({
    id: id as DeviceId,
    name,
    type: isOneOf(TYPES, type) ? type : "other",
    // We can't use a device in a state that we don't know.
    state: isOneOf(STATES, state) ? state : "disconnected",
    isShotScale: connectionRole === "primary",
  }));
}
