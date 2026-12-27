import type { SensorManifest } from "../../../.decaid/rest.ts";
import type { SensorSnapshot } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import { unspecified } from "../faults/deviation.ts";
import { sensorCommandFailed, unknownSensorsChannel } from "../faults/deviations.ts";
import type { Publish, Service } from "../server/service.ts";
import {
  celsius,
  grams,
  millis,
  type Bar,
  type Celsius,
  type Grams,
  type GramsPerSecond,
  type Millis,
} from "../server/units.ts";

type R = "GET /api/v1/sensors" | "GET /api/v1/sensors/{id}" | "POST /api/v1/sensors/{id}/execute";
type C = "ws/v1/sensors/{id}/snapshot";

/** How often a sensor reports. Decaid's own simulated basket uses the same. */
const REPORTS_EVERY = millis(300);

/** A basket with sensors in it, and what they measure. `null` is a reading that Decaid couldn't make out. */
export class Basket {
  temperature: Celsius | null = null;
  pressure: Bar | null = null;
  weightFlow: GramsPerSecond | null = null;
  /** Everything on it, whatever it was tared at. */
  load: Grams | null = null;
  /** Set this to make its commands fail, with this message. */
  failure: string | undefined;
  #tare = grams(0);

  /** What it says it weighs. */
  get weight(): Grams | null {
    return this.load === null ? null : grams(this.load - this.#tare);
  }

  /** Makes what's on it now count as nothing. */
  tare(): void {
    this.#tare = this.load ?? this.#tare;
  }
}

/** A Bengle's thermometer for milk. Decaid has it in its list of sensors, but not in its list of devices. */
export class MilkProbe {
  temperature = celsius(20);
}

/** The sensors that Decaid has found, by the ids it gives them. */
export class MockSensors implements Service<R, C> {
  readonly state = {
    baskets: new Map<string, Basket>(),
    milkProbes: new Map<string, MilkProbe>(),
    /** Baskets that Decaid sees, but isn't connected to. */
    seen: new Map<string, Basket>(),
  };
  /** Decaid sends a new listener the last reading again, however old it is. */
  readonly #lastReadings = new Map<string, SensorSnapshot>();
  readonly #clock: VirtualClock;

  constructor(clock: VirtualClock) {
    this.#clock = clock;
  }

  /** Connects a basket. To disconnect it, delete it from `state.baskets`. */
  addBasket(id: string): Basket {
    const basket = new Basket();
    this.state.baskets.set(id, basket);
    return basket;
  }

  /** Connects a milk probe. To disconnect it, delete it from `state.milkProbes`. */
  addMilkProbe(id: string): MilkProbe {
    const probe = new MilkProbe();
    this.state.milkProbes.set(id, probe);
    return probe;
  }

  /** What each says about itself, by id. */
  get #manifests(): ReadonlyMap<string, Omit<SensorManifest, "id">> {
    const { baskets, milkProbes } = this.state;
    return new Map([
      ...[...baskets.keys()].map((id) => [id, BASKET] as const),
      ...[...milkProbes.keys()].map((id) => [id, MILK_PROBE] as const),
    ]);
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/sensors": () => ({
      status: 200,
      body: [...this.#manifests].map(([id, manifest]) => ({ name: manifest.name ?? id, info: { id, ...manifest } })),
    }),
    "GET /api/v1/sensors/{id}": ({ params: { id } }) => {
      const manifest = this.#manifests.get(id);
      return manifest ? { status: 200, body: { id, ...manifest } } : { status: 404, body: undefined };
    },
    "POST /api/v1/sensors/{id}/execute": ({ params: { id }, body: { commandId } }) => {
      const basket = this.state.baskets.get(id);
      // A probe has no commands, and Decaid does nothing for any.
      if (this.state.milkProbes.has(id)) return { status: 200, body: { timestamp: this.#clock.timestamp, result: {} } };
      if (!basket) return { status: 404, body: undefined };
      if (basket.failure !== undefined) return unspecified(sensorCommandFailed, basket.failure);
      // A real basket ignores a command that it doesn't know.
      if (commandId === "tare") basket.tare();
      const result = commandId === "tare" ? { status: "ok" } : {};
      return { status: 200, body: { timestamp: this.#clock.timestamp, result } };
    },
  };

  readonly channels: Service<R, C>["channels"] = {
    "ws/v1/sensors/{id}/snapshot": {
      greet: ({ id }) => {
        if (!this.#manifests.has(id)) return unspecified(unknownSensorsChannel);
        return this.#lastReadings.get(id);
      },
    },
  };

  emit: Service<R, C>["emit"] = (now: Millis, publish) => {
    if (now % REPORTS_EVERY !== 0) return;
    for (const [id, { temperature, pressure, weight, weightFlow }] of this.state.baskets) {
      this.#report(id, { temperature, pressure, weight, weightFlow }, publish);
    }
    for (const [id, { temperature }] of this.state.milkProbes) this.#report(id, { temperature }, publish);
  };

  #report(id: string, values: Record<string, number | null>, publish: Publish<C>): void {
    const reading = { id, timestamp: this.#clock.timestamp, values };
    this.#lastReadings.set(id, reading);
    publish("ws/v1/sensors/{id}/snapshot", reading, { id });
  }
}

const BASKET = {
  name: "SensorBasket",
  vendor: "DecentEspresso",
  dataChannels: [
    { key: "timestamp", type: "string" },
    { key: "temperature", type: "number", unit: "°C" },
    { key: "pressure", type: "number", unit: "Bar" },
    { key: "weight", type: "number", unit: "g" },
    { key: "weightFlow", type: "number", unit: "g/s" },
  ],
  commands: [{ id: "tare", name: "Tare", description: "Tare sensor scale" }],
} satisfies Omit<SensorManifest, "id">;

const MILK_PROBE = {
  name: "Bengle Milk Probe",
  vendor: "DecentEspresso",
  dataChannels: [
    { key: "timestamp", type: "string" },
    { key: "temperature", type: "number", unit: "°C" },
  ],
  commands: [],
} satisfies Omit<SensorManifest, "id">;
