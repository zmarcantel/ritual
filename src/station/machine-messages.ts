// Turns what Decaid says about the machine into our own types. In Decaid's, every field can be missing, and in ours none
// can: when a message isn't complete, these return `undefined`.

import type { Message } from "../decaid/api.ts";
import { numberOf } from "./number-of.ts";
import { grindOf } from "./grind-of.ts";
import { toState, type MachineState } from "./machine-state.ts";

/** What the machine measures, several times a second. Pressure is in bar, flow in ml/s, and temperatures are in °C. */
export interface Readings {
  readonly state: MachineState;
  readonly pressure: number;
  readonly targetPressure: number;
  readonly flow: number;
  readonly targetFlow: number;
  /** The metal of the group. */
  readonly groupTemperature: number;
  readonly targetGroupTemperature: number;
  /** The water on its way to the group. For hot water, the machine doesn't measure what comes out. */
  readonly mixTemperature: number;
  readonly targetMixTemperature: number;
  readonly steamTemperature: number;
  /** Which of the profile's steps it's at, counted from 0. */
  readonly profileStep: number;
}

/** The water in the tank, in mm. Below `refillLevel`, the machine asks for more. */
export interface Water {
  readonly level: number;
  readonly refillLevel: number;
}

/** How the machine is set to make steam and hot water. Temperatures are in °C, durations in seconds, and volume in ml. */
export interface ShotSettings {
  /** A temperature of 0 means that steam is off. */
  readonly steam: { readonly temperature: number; readonly duration: number };
  readonly hotWater: { readonly temperature: number; readonly volume: number; readonly duration: number };
}

/** Temperatures are in °C, flows in ml/s and volumes in ml. */
export interface SteamSettings {
  /** Below 135°, Decaid turns steam off. */
  readonly temperature: number;
  readonly flow: number;
  /** It stops after this many. */
  readonly seconds: number;
}
export interface HotWaterSettings {
  readonly temperature: number;
  readonly flow: number;
  /** It stops at this many, or after `seconds`. With a scale, Decaid takes it for grams. */
  readonly volume: number;
  readonly seconds: number;
}
export type FlushSettings = SteamSettings;
/** How the machine makes everything that isn't an espresso, as Decaid keeps it. */
export interface MachineSettings {
  readonly steam: SteamSettings;
  readonly hotWater: HotWaterSettings;
  readonly flush: FlushSettings;
}

/** What the next espresso follows. */
export interface Profile {
  readonly title: string;
  /** Cleaning runs as an espresso too. */
  readonly isForDrinking: boolean;
  readonly steps: readonly { readonly name: string }[];
}

/** What the next espresso is to be made with. Each is `undefined` if Decaid hasn't been told. */
export interface Recipe {
  /** In grams. */
  readonly dose: number | undefined;
  readonly targetYield: number | undefined;
  /** In the grinder's own numbers. It's text, because for some grinders it isn't one number. */
  readonly grind: string | undefined;
  /** Of the profile's first step, in °C. */
  readonly temperature: number | undefined;
}

export function toReadings(message: Message<"ws/v1/machine/snapshot">): Readings | undefined {
  const state = message.state && toState(message.state);
  const numbers = {
    pressure: message.pressure,
    targetPressure: message.targetPressure,
    flow: message.flow,
    targetFlow: message.targetFlow,
    groupTemperature: message.groupTemperature,
    targetGroupTemperature: message.targetGroupTemperature,
    mixTemperature: message.mixTemperature,
    targetMixTemperature: message.targetMixTemperature,
    steamTemperature: message.steamTemperature,
    profileStep: message.profileFrame,
  };
  return state && areNumbers(numbers) ? { state, ...numbers } : undefined;
}

export function toWater({ currentLevel, refillLevel }: Message<"ws/v1/machine/waterLevels">): Water | undefined {
  const numbers = { level: currentLevel, refillLevel };
  return areNumbers(numbers) ? numbers : undefined;
}

export function toShotSettings(message: Message<"ws/v1/machine/shotSettings">): ShotSettings | undefined {
  const steam = { temperature: message.targetSteamTemp, duration: message.targetSteamDuration };
  const hotWater = {
    temperature: message.targetHotWaterTemp,
    volume: message.targetHotWaterVolume,
    duration: message.targetHotWaterDuration,
  };
  return areNumbers(steam) && areNumbers(hotWater) ? { steam, hotWater } : undefined;
}

/** `undefined` if there's no whole profile in it. */
export function toProfile({ profile }: Workflow): Profile | undefined {
  if (typeof profile?.title !== "string" || !Array.isArray(profile.steps)) return undefined;
  const steps = (profile.steps as { name?: unknown }[]).map(({ name }) => ({
    name: typeof name === "string" ? name : "",
  }));
  // The same two that Decaid lets run without a scale.
  return { title: profile.title, isForDrinking: isDrinkProfile(profile), steps };
}

export const isDrinkProfile = ({ beverage_type: beverage }: { readonly beverage_type?: unknown }): boolean =>
  beverage !== "cleaning" && beverage !== "calibrate";

export function toRecipe({ context, profile }: Workflow): Recipe {
  const { targetDoseWeight, targetYield, grinderSetting } = context ?? {};
  const [first] = Array.isArray(profile?.steps) ? (profile.steps as { temperature?: unknown }[]) : [];
  return {
    dose: amountOf(targetDoseWeight),
    targetYield: amountOf(targetYield),
    grind: grindOf(grinderSetting),
    temperature: numberOf(first?.temperature),
  };
}

/** `undefined` if some of it is missing. */
export function toSettings({ steamSettings, hotWaterData, rinseData }: Workflow): MachineSettings | undefined {
  const steam = timed(steamSettings);
  const flush = timed(rinseData);
  const hotWater = { ...timed(hotWaterData), volume: numberOf(hotWaterData?.volume) };
  const isWhole = areNumbers(steam) && areNumbers(flush) && areNumbers(hotWater);
  return isWhole ? { steam, hotWater, flush } : undefined;
}
const timed = (raw: Partial<Record<"targetTemperature" | "flow" | "duration", unknown>> | undefined) => ({
  temperature: numberOf(raw?.targetTemperature),
  flow: numberOf(raw?.flow),
  seconds: numberOf(raw?.duration),
});

/** What Decaid is to make next, as it sends it. Nothing in it is sure to be there. */
export interface Workflow {
  readonly context?: Partial<Record<"targetDoseWeight" | "targetYield" | "grinderSetting", unknown>>;
  readonly profile?: Partial<Record<"title" | "steps" | "beverage_type", unknown>>;
  readonly steamSettings?: Partial<Record<"targetTemperature" | "flow" | "duration", unknown>>;
  readonly hotWaterData?: Partial<Record<"targetTemperature" | "flow" | "duration" | "volume", unknown>>;
  readonly rinseData?: Partial<Record<"targetTemperature" | "flow" | "duration", unknown>>;
}

/** Decaid announces all sorts of things on the same channel. `undefined` if it's something else. */
export function workflowIn({ event, data }: Message<"ws/v1/app/events">): Workflow | undefined {
  if (event !== "workflow.snapshot" && event !== "workflow.updated") return undefined;
  return typeof data?.workflow === "object" && data.workflow !== null ? data.workflow : undefined;
}

/** A target of 0 is none. */
const amountOf = (value: unknown): number | undefined => (typeof value === "number" && value > 0 ? value : undefined);

function areNumbers<Name extends string>(values: Record<Name, unknown>): values is Record<Name, number> {
  return Object.values(values).every((value) => typeof value === "number");
}
