import type { SensorManifest } from "../../.decaid/rest.ts";
import type { SensorId } from "./devices.ts";
import { isOneOf } from "./one-of.ts";

/** Which sensor it is, not what it's for: several measure a temperature, and only one of those is sure to be in milk. */
export type SensorKind =
  /** A thermometer for milk, attached to a Bengle. */
  | { readonly type: "bengle-milk-probe" }
  /** Decent's Bluetooth thermometer. */
  | { readonly type: "decent-temp" }
  /** Measures how strong a coffee is. */
  | { readonly type: "difluid-r2" }
  /** A basket that measures temperature, pressure, weight and flow. */
  | { readonly type: "sensor-basket" }
  /** Text for developers, over USB. */
  | { readonly type: "debug-port" }
  /** Raw data from inside a Bengle, for developers. */
  | { readonly type: "bengle-ebus-tap" }
  | { readonly type: "plugin"; readonly name: string; readonly vendor: string }
  /** One that we don't know, from a newer Decaid. */
  | { readonly type: "other"; readonly name: string; readonly vendor: string };

/** What a sensor calls itself. */
interface Label {
  readonly name: string;
  readonly vendor: string;
}

/** What Decaid's own sensors call themselves. Its API files don't list them, so this is from its source. */
const BUILT_IN: Readonly<Record<Exclude<SensorKind["type"], "plugin" | "other">, readonly Label[]>> = {
  "bengle-milk-probe": [{ name: "Bengle Milk Probe", vendor: "DecentEspresso" }],
  "decent-temp": [{ name: "Decent Temp", vendor: "Decent Espresso" }],
  "difluid-r2": [{ name: "DiFluid R2", vendor: "DiFluid" }],
  "sensor-basket": [{ name: "SensorBasket", vendor: "DecentEspresso" }],
  "debug-port": [
    { name: "Debug Port", vendor: "Decent Espresso" },
    // The simulated one.
    { name: "DebugPort", vendor: "DecentEspresso" },
  ],
  "bengle-ebus-tap": [{ name: "Bengle EBus Tap", vendor: "Decent Espresso" }],
};

/** Which sensor it is, by its id and by what it says about itself. */
export function toSensorKind(
  id: SensorId,
  { name = "", vendor = "" }: Pick<SensorManifest, "name" | "vendor">,
): SensorKind {
  // First, because a plugin's sensor can have the name and vendor of a built-in one.
  if (id.startsWith("plugin:")) return { type: "plugin", name, vendor };
  for (const type of Object.keys(BUILT_IN)) {
    if (!isOneOf(BUILT_IN, type)) continue;
    if (BUILT_IN[type].some((label) => label.name === name && label.vendor === vendor)) return { type };
  }
  return { type: "other", name, vendor };
}
