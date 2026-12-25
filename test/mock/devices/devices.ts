import type { DeviceInfo, DevicesState } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import type { MockMachine } from "./machine.ts";
import type { MockScale } from "./scale.ts";

type C = "ws/v1/devices";

/** Decaid's list of devices: those that are there, and those it remembers. */
export class MockDevices implements Service<never, C> {
  /** Every device there has been, by id. Decaid keeps listing those that are gone, until it's told to forget them. */
  readonly state = { remembered: new Map<string, DeviceInfo>() };
  readonly routes = {};
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  readonly #scale: MockScale;
  #reported: string;

  constructor(clock: VirtualClock, machine: MockMachine, scale: MockScale) {
    this.#clock = clock;
    this.#machine = machine;
    this.#scale = scale;
    this.#reported = JSON.stringify(this.#list());
  }

  readonly channels: Service<never, C>["channels"] = {
    "ws/v1/devices": { greet: () => this.#describe(this.#list()) },
  };

  /** Decaid waits 100 ms for more changes before it sends the list, which is a tick. */
  emit: Service<never, C>["emit"] = (_, publish) => {
    const devices = this.#list();
    const text = JSON.stringify(devices);
    if (text !== this.#reported) publish("ws/v1/devices", this.#describe(devices));
    this.#reported = text;
  };

  #list(): DeviceInfo[] {
    const connected = { state: "connected", available: true } as const;
    const present: DeviceInfo[] = [];
    if (this.#machine.state.connected) {
      present.push({ id: this.#machine.id, name: this.#machine.model, type: "machine", ...connected });
    }
    if (this.#scale.state.connected) {
      present.push({ id: this.#scale.id, name: "Mock Scale", type: "scale", ...connected, connectionRole: "primary" });
    }
    const { remembered } = this.state;
    for (const { id, name, type } of present) {
      remembered.set(id, { id, name, type, state: "disconnected", available: false });
    }
    const gone = [...remembered.values()].filter(({ id }) => !present.some((device) => device.id === id));
    const byTypeAndId = (a: DeviceInfo, b: DeviceInfo) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id);
    return [...present, ...gone].toSorted(byTypeAndId);
  }

  #describe(devices: DeviceInfo[]): DevicesState {
    return {
      timestamp: this.#clock.timestamp,
      devices,
      scanning: false,
      connectionStatus: {
        phase: this.#machine.state.connected ? "ready" : "idle",
        foundMachines: [],
        foundScales: [],
        pendingAmbiguity: null,
        error: null,
      },
    };
  }
}
