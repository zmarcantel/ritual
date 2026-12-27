import type { DeviceInfo, DevicesState } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import type { MockGrinder } from "./grinder.ts";
import type { MockMachine } from "./machine.ts";
import type { MockScale } from "./scale.ts";
import type { MockSensors } from "./sensors.ts";

type R = "GET /api/v1/devices" | "POST /api/v1/devices/scan" | "PUT /api/v1/devices/connect";
type C = "ws/v1/devices";

/** Decaid's list of devices: those that are there, and those it remembers. */
export class MockDevices implements Service<R, C> {
  /** Every machine and scale there has been, by id. Decaid keeps listing those that are gone, until it's told to forget them. */
  readonly state = {
    remembered: new Map<string, DeviceInfo>(),
    /** Those that are on and close enough, although Decaid isn't connected to them. It only knows once it has searched. */
    inReach: new Set<string>(),
  };
  /** What the last search found. */
  readonly #found = new Set<string>();
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  readonly #scale: MockScale;
  readonly #sensors: MockSensors;
  readonly #grinder: MockGrinder;
  #reported: string;

  constructor(clock: VirtualClock, machine: MockMachine, scale: MockScale, sensors: MockSensors, grinder: MockGrinder) {
    this.#clock = clock;
    this.#machine = machine;
    this.#scale = scale;
    this.#sensors = sensors;
    this.#grinder = grinder;
    this.#reported = JSON.stringify(this.#list());
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/devices": () => ({ status: 200, body: this.#list() }),
    // A real search takes 15 seconds or so. Here the answer is there at once.
    "POST /api/v1/devices/scan": ({ query }) => {
      if (query?.connect !== false) throw new Error("The mock doesn't connect by itself after a search yet.");
      this.#found.clear();
      for (const id of this.state.inReach) this.#found.add(id);
      return { status: 200, body: this.#list() };
    },
    "PUT /api/v1/devices/connect": ({ body }) => {
      const id = body?.deviceId;
      if (!id) return { status: 400, body: undefined };
      const before = this.#list().find((device) => device.id === id);
      if (!before?.available) return { status: 404, body: undefined };
      // Decaid lets go of the scale while the machine sleeps, and doesn't take it back until that wakes.
      if (id === this.#scale.id && before.state !== "connected" && this.#machine.status.state === "sleeping") {
        const refusal = { outcome: "conflict", state: "disconnected", connectionError: null } as const;
        return { status: 409, body: { deviceId: id, operation: "connect", ...refusal } };
      }
      const outcome = before.state === "connected" ? "alreadyConnected" : "connected";
      this.#connect(id);
      return {
        status: 200,
        body: { deviceId: id, operation: "connect", outcome, state: "connected", connectionError: null },
      };
    },
  };

  #connect(id: string): void {
    const basket = this.#sensors.state.seen.get(id);
    if (id === this.#machine.id) this.#machine.state.connected = true;
    else if (id === this.#scale.id) this.#scale.state.connected = true;
    else if (basket) {
      this.#sensors.state.seen.delete(id);
      this.#sensors.state.baskets.set(id, basket);
    }
    this.state.inReach.delete(id);
    this.#found.delete(id);
  }

  readonly channels: Service<R, C>["channels"] = {
    "ws/v1/devices": { greet: () => this.#describe(this.#list()) },
  };

  /** Decaid waits 100 ms for more changes before it sends the list, which is a tick. */
  emit: Service<R, C>["emit"] = (_, publish) => {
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
    const gone = [...remembered.values()]
      .filter(({ id }) => !present.some((device) => device.id === id))
      .map((device) => ({ ...device, available: this.#found.has(device.id) }));
    // It doesn't remember these, and a milk probe is never in this list.
    for (const id of this.#sensors.state.baskets.keys()) {
      present.push({ id, name: "SensorBasket", type: "sensor", ...connected });
    }
    for (const id of this.#sensors.state.seen.keys()) {
      present.push({ id, name: "SensorBasket", type: "sensor", state: "disconnected", available: true });
    }
    const grinder = this.#grinder.state.connected;
    if (grinder) present.push({ id: grinder.id, name: grinder.name, type: "grinder", ...connected });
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
