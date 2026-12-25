import type { SensorManifest } from "../../../.decaid/rest.ts";
import type { SensorSnapshot } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import { unspecified } from "../faults/deviation.ts";
import { sensorCommandFailed, unknownSensorsChannel } from "../faults/deviations.ts";
import type { Service } from "../server/service.ts";
import {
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

/** The sensors that Decaid has found, by the ids it gives them. */
export class MockSensors implements Service<R, C> {
  readonly state = { baskets: new Map<string, Basket>() };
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

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/sensors": () => ({
      status: 200,
      body: [...this.state.baskets.keys()].map((id) => ({ name: BASKET.name, info: { id, ...BASKET } })),
    }),
    "GET /api/v1/sensors/{id}": ({ params: { id } }) =>
      this.state.baskets.has(id) ? { status: 200, body: { id, ...BASKET } } : { status: 404, body: undefined },
    "POST /api/v1/sensors/{id}/execute": ({ params: { id }, body: { commandId } }) => {
      const basket = this.state.baskets.get(id);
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
        if (!this.state.baskets.has(id)) return unspecified(unknownSensorsChannel);
        return this.#lastReadings.get(id);
      },
    },
  };

  emit: Service<R, C>["emit"] = (now: Millis, publish) => {
    if (now % REPORTS_EVERY !== 0) return;
    for (const [id, { temperature, pressure, weight, weightFlow }] of this.state.baskets) {
      const values = { temperature, pressure, weight, weightFlow };
      const reading = { id, timestamp: this.#clock.timestamp, values };
      this.#lastReadings.set(id, reading);
      publish("ws/v1/sensors/{id}/snapshot", reading, { id });
    }
  };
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
