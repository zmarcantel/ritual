import { createSignal, createStore } from "solid-js";
import type { SensorSnapshot } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import type { SensorId } from "./devices.ts";
import { mergeInto } from "./live.ts";
import { createQuestion } from "./question.ts";
import { toSensorKind, type SensorKind } from "./sensor-kind.ts";

/** What a sensor sends, by what it calls each value. What it couldn't measure is left out. */
export type SensorReading = Readonly<Record<string, number | string | boolean>>;

/** What a sensor is as a thermometer. */
export interface Thermometer {
  /** In °C, however long ago it was measured. `undefined` until there's one, or when it couldn't be measured. */
  readonly lastTemperature: number | undefined;
}

/** A sensor that Decaid has found. When it comes back after being gone, it's a new one. */
export interface Sensor {
  readonly id: SensorId;
  readonly name: string;
  readonly kind: SensorKind;
  /**
   * `undefined` until there's one. **It can be old**: some sensors only send something when they're asked to measure, so
   * silence doesn't mean that anything is wrong.
   */
  readonly lastReading: SensorReading | undefined;
  /** `undefined` for one that doesn't measure a temperature. This doesn't say what of, and it may not be milk. */
  readonly thermometer: Thermometer | undefined;
}

type OpenSensor = Sensor & { close(): void };

/** The sensors, as a list that's kept up to date by asking for it: Decaid doesn't announce when it changes. */
export function createSensors(transport: Transport) {
  const [sensors, setSensors] = createSignal<readonly OpenSensor[]>([]);
  // The same as `sensors`, but up to date at once.
  let current: readonly OpenSensor[] = [];

  function show(found: readonly Found[]): void {
    const next = found.map((each) => current.find(({ id }) => id === each.id) ?? createSensor(transport, each));
    for (const sensor of current) if (!next.includes(sensor)) sensor.close();
    const isSame = next.length === current.length && next.every((sensor, index) => sensor === current[index]);
    current = next;
    if (!isSame) setSensors(next);
  }
  const question = createQuestion(() => askSensors(transport), show);

  return {
    get all(): readonly Sensor[] {
      return sensors();
    },
    ask: () => question.ask(),
    /** Until they're asked for again, there are none. */
    forget(): void {
      question.giveUp();
      show([]);
    },
  };
}

function createSensor(transport: Transport, { id, name, vendor, channels }: Found): OpenSensor {
  const [store, setStore] = createStore<{ reading?: SensorReading }>({});
  const channel = transport.subscribe(
    "ws/v1/sensors/{id}/snapshot",
    {
      onMessage(message) {
        const reading = toReading(message);
        setStore((draft) => {
          mergeInto(draft, "reading", reading);
        });
      },
    },
    { params: { id } },
  );
  const thermometer: Thermometer = {
    get lastTemperature() {
      const temperature = store.reading?.temperature;
      return typeof temperature === "number" ? temperature : undefined;
    },
  };
  return {
    id,
    name,
    kind: toSensorKind(id, { name, vendor }),
    get lastReading() {
      return store.reading;
    },
    thermometer: channels.some(isTemperature) ? thermometer : undefined,
    close: () => channel.close(),
  };
}

/** One of the things that a sensor measures. */
interface Measure {
  readonly key: string;
  readonly unit: string | undefined;
}
interface Found {
  readonly id: SensorId;
  readonly name: string;
  readonly vendor: string;
  readonly channels: readonly Measure[];
}

/** Decaid's own sensors write the unit in two ways. One in Fahrenheit isn't a thermometer to us. */
const CELSIUS: readonly unknown[] = ["°C", "Celsius"];
const isTemperature = ({ key, unit }: Measure): boolean => key === "temperature" && CELSIUS.includes(unit);

async function askSensors(transport: Transport): Promise<Found[] | undefined> {
  const answer = await transport.request("GET /api/v1/sensors");
  const body: unknown = answer.type === "ok" ? answer.body : undefined;
  return Array.isArray(body) ? body.flatMap((each: unknown) => toFound(each) ?? []) : undefined;
}

/** The spec has the id in `info`, and the channels in `dataChannels`. Decaid has the id next to `info`, and `data`. */
function toFound(item: unknown): Found | undefined {
  if (!isObject(item) || !isObject(item.info)) return undefined;
  const { info } = item;
  const id = item.id ?? info.id;
  if (typeof id !== "string") return undefined;
  const channels = info.data ?? info.dataChannels;
  return {
    // One of the two places where text becomes an id: not every sensor is in the list of devices.
    id: id as SensorId,
    name: textOr(info.name, id),
    vendor: textOr(info.vendor, ""),
    channels: Array.isArray(channels) ? channels.flatMap((each: unknown) => toMeasure(each) ?? []) : [],
  };
}

function toMeasure(channel: unknown): Measure | undefined {
  if (!isObject(channel) || typeof channel.key !== "string") return undefined;
  return { key: channel.key, unit: typeof channel.unit === "string" ? channel.unit : undefined };
}

/** The spec has the values in `values`. Decaid has them next to the time. */
function toReading(message: Partial<SensorSnapshot>): SensorReading {
  const reading: Record<string, number | string | boolean> = {};
  for (const [name, value] of Object.entries(message.values ?? message)) {
    if (name === "timestamp") continue;
    if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") reading[name] = value;
  }
  return reading;
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;
const textOr = (value: unknown, otherwise: string): string => (typeof value === "string" ? value : otherwise);
