// Those of Decaid's settings that somebody can change on Ritual's settings pages. They count for every skin.

import type { ReaSettings, ReaSettingsChargingMode, ReaSettingsScalePowerMode } from "../../.decaid/rest.ts";
import type { CommandResult } from "./command.ts";
import { numberOf } from "./number-of.ts";
import { isOneOf } from "./one-of.ts";

export type ScaleAsleep = ReaSettingsScalePowerMode;
export type Charging = ReaSettingsChargingMode;

export interface Options {
  /** What happens to the scale while the machine sleeps. */
  readonly scaleAsleep: ScaleAsleep;
  /** Whether Decaid refuses to zero the scale while a shot runs. */
  readonly keepsZero: boolean;
  /** How many seconds of flow before the target Decaid stops a shot, and hot water. */
  readonly shotAhead: number;
  readonly waterAhead: number;
  /** Whether hot water stops at its weight, when there's a scale. */
  readonly weighsWater: boolean;
  readonly charging: Charging;
  /** Whether it doesn't charge from bedtime until morning. Decaid only does that if it doesn't always charge. */
  readonly pausesAtNight: boolean;
  /** In minutes since midnight. Ritual's own night is the same one. */
  readonly bedtime: number;
  readonly morning: number;
  /** Whether the screen stays dim below 30%. */
  readonly dimsWhenLow: boolean;
  /** Decaid updates itself, its skins and its plugins, and looks for firmware. */
  readonly updatesItself: boolean;
}

/** The tablet's own. */
export interface TabletBattery {
  readonly percent: number;
  /** Whether the machine gives it power. */
  readonly isCharging: boolean;
}

/** How somebody has set Decaid. */
export interface DecaidOptions {
  /** Without what Decaid doesn't say, such as everything until it has answered. */
  readonly now: Partial<Options>;
  /** `undefined` where Decaid can't tell, such as on a computer. */
  readonly battery: TabletBattery | undefined;
  change(options: Partial<Options>): Promise<CommandResult>;
}

const SCALE_ASLEEP: Readonly<Record<ScaleAsleep, true>> = { disabled: true, displayOff: true, disconnect: true };
const CHARGING: Readonly<Record<Charging, true>> = {
  disabled: true,
  longevity: true,
  balanced: true,
  highAvailability: true,
};

/** Decaid's name for each. With this, it doesn't compile when one is missing, or has another type there. */
const NAMES = {
  scaleAsleep: "scalePowerMode",
  keepsZero: "blockTareDuringShot",
  shotAhead: "weightFlowMultiplier",
  waterAhead: "hotWaterFlowMultiplier",
  weighsWater: "stopHotWaterAtWeight",
  charging: "chargingMode",
  pausesAtNight: "nightModeEnabled",
  bedtime: "nightModeSleepTime",
  morning: "nightModeMorningTime",
  dimsWhenLow: "lowBatteryBrightnessLimit",
  updatesItself: "automaticUpdateCheck",
} as const satisfies {
  readonly [Name in keyof Options]: {
    [Raw in keyof ReaSettings]-?: Options[Name] extends NonNullable<ReaSettings[Raw]> ? Raw : never;
  }[keyof ReaSettings];
};

const flagOf = (value: unknown) => (typeof value === "boolean" ? value : undefined);
const READ: { readonly [Name in keyof Options]: (value: unknown) => Options[Name] | undefined } = {
  scaleAsleep: (value) => (isOneOf(SCALE_ASLEEP, value) ? value : undefined),
  keepsZero: flagOf,
  shotAhead: numberOf,
  waterAhead: numberOf,
  weighsWater: flagOf,
  charging: (value) => (isOneOf(CHARGING, value) ? value : undefined),
  pausesAtNight: flagOf,
  bedtime: numberOf,
  morning: numberOf,
  dimsWhenLow: flagOf,
  updatesItself: flagOf,
};
const ALL = Object.keys(NAMES) as readonly (keyof Options)[];

export function toOptions(raw: ReaSettings): Partial<Options> {
  const read = ALL.map((name) => [name, READ[name](raw[NAMES[name]])] as const);
  return Object.fromEntries(read.filter(([, value]) => value !== undefined));
}

export function toRawOptions(options: Partial<Options>): Partial<ReaSettings> {
  return Object.fromEntries(ALL.filter((name) => name in options).map((name) => [NAMES[name], options[name]]));
}

export function toBattery({ chargingState }: ReaSettings): TabletBattery | undefined {
  const percent = numberOf(chargingState?.batteryPercent);
  return percent === undefined ? undefined : { percent, isCharging: chargingState?.usbChargerOn === true };
}
