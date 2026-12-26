import type { DeviceInfo, DeviceInfoState, DeviceInfoType } from "../../.decaid/websocket-schemas.ts";
import type { Message } from "../decaid/api.ts";
import { isOneOf } from "./one-of.ts";

/** What a device is. `other` is one that we don't know, from a newer Decaid. */
export type DeviceType = DeviceInfoType | "other";

declare const isIdOf: unique symbol;
/**
 * Which device it is. It only ever comes from Decaid, so it's a type that a piece of text written by hand isn't. The id
 * of one type of device isn't an id of another.
 */
export type DeviceId<Type extends DeviceType = DeviceType> = string & { readonly [isIdOf]: Type };
export type ScaleId = DeviceId<"scale">;
export type SensorId = DeviceId<"sensor">;
/** A grinder that's connected. The records that Decaid keeps of grinders have ids of another sort. */
export type GrinderId = DeviceId<"grinder">;

/** One of the devices that Decaid knows, there or not. */
export type Device = { readonly [Type in DeviceType]: DeviceOf<Type> }[DeviceType];

interface DeviceOf<Type extends DeviceType> {
  readonly id: DeviceId<Type>;
  readonly name: string;
  readonly type: Type;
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
  return message.devices.map(toDevice);
}

function toDevice({ id, name, type, state, connectionRole }: DeviceInfo): Device {
  const device = {
    id,
    name,
    type: isOneOf(TYPES, type) ? type : "other",
    // We can't use a device in a state that we don't know.
    state: isOneOf(STATES, state) ? state : "disconnected",
    isShotScale: connectionRole === "primary",
  } as const;
  // One of the two places where text becomes an id. The id's type follows from the device's, which TypeScript can't work out.
  return device as Device;
}
