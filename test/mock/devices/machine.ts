import type {
  De1AdvancedSettingsResponseRefillKitSetting,
  MachineCapabilities,
  MachineSnapshot as RestSnapshot,
  Profile,
  ShotSettings,
} from "../../../.decaid/rest.ts";
import { TICK, type VirtualClock } from "../server/clock.ts";
import { unspecified } from "../faults/deviation.ts";
import { noMachine, unlistedStateInRest, unlistedStateOnChannel } from "../faults/deviations.ts";
import { Espresso, SOAKS_UP, TICK_SECONDS } from "./espresso.ts";
import { isInChannelSpec, isInRestSpec, type MachineState, type MachineStatus } from "./machine-state.ts";
import type { Service } from "../server/service.ts";
import {
  celsius,
  grams,
  gramsPerSecond,
  millimeters,
  millis,
  mlPerSecond,
  seconds,
  type Celsius,
  type Grams,
  type Millis,
  type MlPerSecond,
} from "../server/units.ts";

type R =
  | "GET /api/v1/machine/settings"
  | "POST /api/v1/machine/settings"
  | "GET /api/v1/machine/settings/advanced"
  | "POST /api/v1/machine/settings/advanced"
  | "GET /api/v1/machine/firmware"
  | "GET /api/v1/machine/info"
  | "GET /api/v1/machine/state"
  | "PUT /api/v1/machine/state/{newState}"
  | "GET /api/v1/machine/capabilities"
  | "POST /api/v1/machine/profile"
  | "POST /api/v1/machine/shotSettings"
  | "GET /api/v1/machine/waterLevels"
  | "POST /api/v1/machine/waterLevels";
type C = "ws/v1/machine/snapshot" | "ws/v1/machine/shotSettings" | "ws/v1/machine/waterLevels";

export type MachineModel = "DE1" | "Bengle";
export interface MachineOptions {
  readonly model?: MachineModel;
  /** With one, it can only be started at the group head. It has one unless this says otherwise, as nearly all machines do. */
  readonly groupHeadController?: boolean;
  /** Whether it says that it fills its own tank. It doesn't really. */
  readonly refillKit?: boolean;
}

/** What it can be started to do. */
export type Task = "espresso" | "steam" | "hotWater" | "flush";
/** What it's doing. */
type Activity =
  | { readonly type: "idle" }
  | { readonly type: "sleeping" }
  | { readonly type: "needsWater" }
  | { readonly type: "espresso"; readonly shot: Espresso }
  /** `purging` is how long the wand has been purged. It isn't until somebody stops the steam, not even when the time is up. */
  | { readonly type: "steam"; elapsed: Millis; purging?: Millis }
  | { readonly type: "hotWater" | "flush"; elapsed: Millis }
  /** Anything that isn't simulated, such as an error. It stays like this until a test changes it. */
  | { readonly type: "other"; readonly status: MachineStatus };

/** What a machine reports, whichever spec it's for. */
export type Readings = Omit<Required<RestSnapshot>, "state">;

/** Decaid's own simulated machine reports as often. */
const REPORTS_IDLE_EVERY = millis(500);
const REPORTS_WATER_EVERY = millis(1_000);

const ROOM = 20;
/**
 * How a group heats up, from recordings of a DE1Pro: https://github.com/decentespresso/decaid/issues/1396. It says that
 * it's ready well before it's at its target, and it slows down twice. We have no recordings of a Bengle, so it does the same.
 */
const READY_BELOW_TARGET = 10;
const SLOWS_DOWN_AT = 63;
const DEGREES_PER_SECOND = { atFirst: 0.7, untilReady: 0.3, onceReady: 0.12 };
/** These two are guesses. */
const STEAM_HEATS_BY = 5;
const COOLS_BY = 0.1;
/** How far the tank's level falls for each ml. */
const MM_PER_ML = 0.03;
/** Coffee drips on for a moment after the water stops. This is how much of the change the drips catch up with a tick. */
const DRIP_RESPONSE = 0.12;
/** So a Bengle stops this many seconds of flow before its target. */
const DRIPS_FOR = 0.8;
const STEAM_PREPARES = millis(500);
/** On a real DE1XL, it was 4.6s after the time had run out, and about 6s after somebody stopped it. */
const STEAM_PURGES = millis(5_000);

/** A DE1 or a Bengle, that's switched on, warm and full of water. */
export class MockMachine implements Service<R, C> {
  // Both set by `replaceWith`.
  model!: MachineModel;
  groupHeadController!: boolean;
  refillKit!: boolean;
  readonly state = {
    connected: true,
    activity: { type: "idle" } as Activity,
    groupTemperature: celsius(90),
    steamTemperature: celsius(150),
    waterLevel: millimeters(50),
    /** Below this, it asks for water. */
    refillLevel: millimeters(5),
    /** How hard it is to get water through the coffee. 1 is normal, more is a finer grind, and less is a coarser one. */
    puckResistance: 1,
    /** How much water goes in before any coffee comes out, in ml. */
    puckSoaksUp: SOAKS_UP,
    /** What's falling into the cup. */
    intoCup: gramsPerSecond(0),
    profile: DEFAULT_PROFILE,
    shotSettings: DEFAULT_SHOT_SETTINGS,
    steamFlow: mlPerSecond(0.8),
    steamPurgeMode: 0,
    refillKitSetting: 2 as De1AdvancedSettingsResponseRefillKitSetting,
    /** What Decaid knows to be newer than the machine has. */
    newFirmware: undefined as { readonly version: string; readonly notes: string } | undefined,
    hotWaterFlow: mlPerSecond(10),
    flush: { flow: mlPerSecond(6), duration: 10 },
    /** Only a Bengle stops by itself at a weight. 0 turns it off. */
    stopAtWeight: grams(0),
  };
  /** When it was last asked to stop, for telling why a shot ended. */
  stopRequestedAt: Millis | undefined;
  #flow = mlPerSecond(0);
  /** What a Bengle's own scale has measured in this shot. */
  #inCup: Grams = grams(0);
  #reportedSettings: string | undefined;
  readonly #clock: VirtualClock;

  constructor(clock: VirtualClock, options?: MachineOptions) {
    this.#clock = clock;
    this.replaceWith(options);
  }

  /** What Decaid calls it, such as `mock-de1`. */
  get id(): string {
    return `mock-${this.model.toLowerCase()}`;
  }

  /** Puts another machine in its place, in the same condition. Decaid sees it as another device. */
  replaceWith({ model = "DE1", groupHeadController = true, refillKit = false }: MachineOptions = {}): void {
    this.model = model;
    this.groupHeadController = groupHeadController;
    this.refillKit = refillKit;
  }

  get status(): MachineStatus {
    const { activity } = this.state;
    switch (activity.type) {
      case "idle":
        // Decaid doesn't really send `heating`: see the deviation `heatingLooksIdle`.
        return this.#isReady ? { state: "idle", substate: "idle" } : { state: "heating", substate: "preparingForShot" };
      case "sleeping":
      case "needsWater":
        return { state: activity.type, substate: "idle" };
      case "espresso":
        return { state: "espresso", substate: activity.shot.substate };
      case "steam": {
        const { elapsed, purging } = activity;
        if (purging !== undefined) return { state: "steam", substate: "pouringDone" };
        if (elapsed < STEAM_PREPARES) return { state: "steam", substate: "preparingForShot" };
        return { state: "steam", substate: elapsed < this.#steamEnds ? "pouring" : "puffing" };
      }
      case "hotWater":
      case "flush":
        return { state: activity.type, substate: "pouring" };
      case "other":
        return activity.status;
    }
  }

  get readings(): Readings {
    const { activity, groupTemperature, steamTemperature } = this.state;
    const shot = activity.type === "espresso" ? activity.shot : undefined;
    return {
      timestamp: this.#clock.timestamp,
      flow: round(this.flow),
      pressure: round(shot?.pressure ?? 0),
      targetFlow: round(shot?.targetFlow ?? 0),
      targetPressure: round(shot?.targetPressure ?? 0),
      mixTemperature: round(groupTemperature),
      groupTemperature: round(groupTemperature),
      targetMixTemperature: this.#targetTemperature,
      targetGroupTemperature: this.#targetTemperature,
      profileFrame: shot?.frame ?? 0,
      steamTemperature: Math.round(steamTemperature),
    };
  }

  /** The water it's using, whatever for. */
  get flow(): MlPerSecond {
    const { activity } = this.state;
    return activity.type === "espresso" ? activity.shot.flow : this.#flow;
  }

  /** Whether Decaid won't even pass it on. */
  refuses: (wanted: MachineState) => boolean = () => false;

  /** Does what Decaid was asked to make it do. With a group head controller, it can be stopped like this, but not started. */
  request(wanted: MachineState): void {
    switch (wanted) {
      case "idle":
        this.stopRequestedAt = this.#clock.now;
        return this.stop();
      case "sleeping":
        if (this.state.activity.type === "idle") this.state.activity = { type: "sleeping" };
        return;
      case "skipStep":
        if (this.state.activity.type === "espresso") this.state.activity.shot.skipStep();
        return;
      case "espresso":
      case "steam":
      case "hotWater":
      case "flush":
        // Decaid's notes only name espresso. That it's all four comes from Decent's older app, de1app.
        if (!this.groupHeadController) this.#start(wanted);
        return;
      default:
        throw new Error(`The simulated machine can't go to ${wanted} yet.`);
    }
  }

  /** Someone taps one of the buttons on the group head: it starts, or stops if it was doing something. */
  tapGroupHead(task: Task): void {
    if (!this.groupHeadController) throw new Error("This machine has nothing to tap on its group head.");
    if (this.state.activity.type === "idle") this.#start(task);
    else this.stop();
  }

  /** Stops what it's doing, or wakes it. */
  stop(): void {
    const { activity } = this.state;
    if (activity.type === "espresso") activity.shot.stop();
    else if (activity.type === "steam") {
      // Decaid's API only has a number for it. That it's this comes from what Decent's own skin calls it: "Two Tap Stop".
      const isFirstTap = this.status.substate !== "puffing" && this.state.steamPurgeMode === 1;
      if (isFirstTap) activity.elapsed = millis(Math.max(activity.elapsed, this.#steamEnds));
      else activity.purging ??= millis(0);
    } else if (activity.type !== "needsWater" && activity.type !== "other") this.state.activity = { type: "idle" };
  }

  #start(task: Task): void {
    if (this.state.activity.type !== "idle") return;
    this.#inCup = grams(0);
    this.state.activity =
      task === "espresso"
        ? { type: "espresso", shot: new Espresso(this.state.profile, this.state.puckSoaksUp) }
        : { type: task, elapsed: millis(0) };
  }

  tick(): void {
    this.#work();
    this.#heat();
    this.state.waterLevel = millimeters(Math.max(0, this.state.waterLevel - this.flow * TICK_SECONDS * MM_PER_ML));

    const { activity, waterLevel, refillLevel } = this.state;
    if (activity.type === "idle" && waterLevel < refillLevel) this.state.activity = { type: "needsWater" };
    if (activity.type === "needsWater" && waterLevel >= refillLevel) this.state.activity = { type: "idle" };
  }

  #work(): void {
    const { activity, shotSettings } = this.state;
    let output = mlPerSecond(0);
    let isDone = false;
    this.#flow = mlPerSecond(0);
    switch (activity.type) {
      case "espresso":
        isDone = !activity.shot.tick(this.#isReady, this.state.puckResistance);
        output = activity.shot.output;
        break;
      case "steam":
        if (activity.purging === undefined) activity.elapsed = millis(activity.elapsed + TICK);
        else activity.purging = millis(activity.purging + TICK);
        if (this.status.substate === "pouring") this.#flow = this.state.steamFlow;
        isDone = (activity.purging ?? 0) >= STEAM_PURGES;
        break;
      case "hotWater": {
        activity.elapsed = millis(activity.elapsed + TICK);
        this.#flow = output = this.state.hotWaterFlow;
        const { targetHotWaterVolume = 0, targetHotWaterDuration = 0 } = shotSettings;
        const isFull = targetHotWaterVolume > 0 && (activity.elapsed / 1_000) * this.#flow >= targetHotWaterVolume;
        isDone = isFull || activity.elapsed >= seconds(targetHotWaterDuration);
        break;
      }
      case "flush":
        activity.elapsed = millis(activity.elapsed + TICK);
        this.#flow = this.state.flush.flow;
        isDone = activity.elapsed >= seconds(this.state.flush.duration);
        break;
      default:
    }
    this.#drip(output);
    if (isDone) this.state.activity = { type: "idle" };
  }

  #drip(output: MlPerSecond): void {
    const { activity, intoCup, stopAtWeight } = this.state;
    // A ml of coffee weighs about a gram.
    const drips = intoCup + (output - intoCup) * DRIP_RESPONSE;
    this.state.intoCup = gramsPerSecond(drips < 0.01 ? 0 : drips);
    this.#inCup = grams(this.#inCup + this.state.intoCup * TICK_SECONDS);

    const stopsItself = this.model === "Bengle" && stopAtWeight > 0 && activity.type === "espresso";
    if (stopsItself && this.#inCup + this.state.intoCup * DRIPS_FOR >= stopAtWeight) activity.shot.stop();
  }

  #heat(): void {
    const { activity, shotSettings, groupTemperature, steamTemperature } = this.state;
    const isOff = activity.type === "sleeping";
    const { atFirst, untilReady, onceReady } = DEGREES_PER_SECOND;
    const groupHeatsBy = this.#isReady ? onceReady : groupTemperature < SLOWS_DOWN_AT ? atFirst : untilReady;
    this.state.groupTemperature = approach(groupTemperature, isOff ? ROOM : this.#targetTemperature, groupHeatsBy);
    const steamTarget = isOff ? ROOM : (shotSettings.targetSteamTemp ?? 0);
    this.state.steamTemperature = approach(steamTemperature, steamTarget, STEAM_HEATS_BY);
  }

  get #targetTemperature(): Celsius {
    const { activity, profile } = this.state;
    const step = activity.type === "espresso" ? activity.shot.step : profile.steps[0];
    return celsius(step?.temperature ?? ROOM);
  }

  /** Whether it's warm enough to brew. */
  get #isReady(): boolean {
    return this.state.groupTemperature >= this.#targetTemperature - READY_BELOW_TARGET;
  }

  get #steamEnds(): Millis {
    return millis(STEAM_PREPARES + seconds(this.state.shotSettings.targetSteamDuration ?? 0));
  }

  get #waterLevels() {
    return { currentLevel: round(this.state.waterLevel), refillLevel: this.state.refillLevel };
  }

  get #snapshot() {
    const { status, readings } = this;
    return isInChannelSpec(status)
      ? { ...readings, state: status }
      : unspecified(unlistedStateOnChannel, { ...readings, state: status });
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/machine/info": () => {
      if (!this.state.connected) return unspecified(noMachine);
      const extra = { voltage: 230, refillKit: this.refillKit };
      const model = this.model === "DE1" ? "DE1Pro" : "Bengle";
      const body = { version: "1337", model, serialNumber: "mock", GHC: this.groupHeadController, extra };
      return { status: 200, body };
    },
    "GET /api/v1/machine/state": () => {
      if (!this.state.connected) return unspecified(noMachine);
      const { status, readings } = this;
      return isInRestSpec(status)
        ? { status: 200, body: { ...readings, state: status } }
        : unspecified(unlistedStateInRest, { ...readings, state: status });
    },
    "PUT /api/v1/machine/state/{newState}": ({ params: { newState } }) => {
      if (!this.state.connected) return unspecified(noMachine);
      // The spec has already checked that it's one of them.
      const wanted = newState as MachineState;
      if (this.refuses(wanted)) {
        return {
          status: 400,
          body: { type: "block_no_scale", details: "No scale detected, blocking espresso request" },
        };
      }
      this.request(wanted);
      return { status: 200, body: undefined };
    },
    "GET /api/v1/machine/settings": () => {
      if (!this.state.connected) return unspecified(noMachine);
      return { status: 200, body: { steamPurgeMode: this.state.steamPurgeMode } };
    },
    "POST /api/v1/machine/settings": ({ body: { steamPurgeMode, ...others } }) => {
      if (!this.state.connected) return { status: 500, body: undefined };
      onlyKnown(others);
      if (typeof steamPurgeMode === "number") this.state.steamPurgeMode = steamPurgeMode;
      return { status: 202, body: undefined };
    },
    "GET /api/v1/machine/settings/advanced": () => {
      if (!this.state.connected) return unspecified(noMachine);
      return { status: 200, body: { refillKitSetting: this.state.refillKitSetting } };
    },
    "POST /api/v1/machine/settings/advanced": ({ body: { refillKitSetting, ...others } }) => {
      if (!this.state.connected) return { status: 500, body: undefined };
      onlyKnown(others);
      if (typeof refillKitSetting === "number") this.state.refillKitSetting = refillKitSetting;
      return { status: 202, body: undefined };
    },
    "GET /api/v1/machine/firmware": () => {
      const { newFirmware, connected } = this.state;
      const id = newFirmware && `de1-${newFirmware.version}`;
      return {
        status: 200,
        body: {
          artifacts: newFirmware
            ? [{ id, source: "bundled", versionLabel: newFirmware.version, releaseNotes: newFirmware.notes }]
            : [],
          machine: connected ? { model: "DE1Pro", build: 1337 } : null,
          recommendedArtifactId: id ?? null,
          updateAvailable: connected ? id !== undefined : null,
          operation: { state: "idle" },
        },
      };
    },
    "GET /api/v1/machine/capabilities": () => {
      if (!this.state.connected) return unspecified(noMachine);
      return { status: 200, body: { capabilities: [...CAPABILITIES[this.model]] } };
    },
    "POST /api/v1/machine/profile": ({ body }) => {
      if (!this.state.connected) return { status: 500, body: undefined };
      this.state.profile = body;
      return { status: 200, body: undefined };
    },
    "POST /api/v1/machine/shotSettings": ({ body }) => {
      if (!this.state.connected) return { status: 500, body: undefined };
      this.state.shotSettings = body;
      return { status: 200, body: undefined };
    },
    "GET /api/v1/machine/waterLevels": () =>
      this.state.connected ? { status: 200, body: this.#waterLevels } : { status: 500, body: undefined },
    "POST /api/v1/machine/waterLevels": ({ body }) => {
      if (!this.state.connected) return { status: 500, body: undefined };
      if (body.refillLevel !== undefined) this.state.refillLevel = millimeters(Math.trunc(body.refillLevel));
      return { status: 202, body: undefined };
    },
  };

  // Without a machine, its channels stay open, and silent.
  readonly channels: Service<R, C>["channels"] = {
    "ws/v1/machine/snapshot": { greet: () => (this.state.connected ? this.#snapshot : undefined) },
    "ws/v1/machine/shotSettings": { greet: () => (this.state.connected ? this.state.shotSettings : undefined) },
    "ws/v1/machine/waterLevels": { greet: () => (this.state.connected ? this.#waterLevels : undefined) },
  };

  emit: Service<R, C>["emit"] = (now, publish) => {
    if (!this.state.connected) return;
    const isBusy = ["espresso", "steam", "hotWater", "flush"].includes(this.state.activity.type);
    if (isBusy || now % REPORTS_IDLE_EVERY === 0) publish("ws/v1/machine/snapshot", this.#snapshot);
    if (now % REPORTS_WATER_EVERY === 0) publish("ws/v1/machine/waterLevels", this.#waterLevels);

    const settings = JSON.stringify(this.state.shotSettings);
    if (this.#reportedSettings !== undefined && settings !== this.#reportedSettings) {
      publish("ws/v1/machine/shotSettings", this.state.shotSettings);
    }
    this.#reportedSettings = settings;
  };
}

function onlyKnown(others: object): void {
  const [other] = Object.keys(others);
  if (other !== undefined) throw new Error(`The mock doesn't have the machine's setting ${other} yet.`);
}

type Capability = MachineCapabilities["capabilities"][number];

/**
 * The extras that the machine itself has, rather than what Decaid does for it. So an empty list doesn't mean that it can't
 * be woken on a schedule or stopped at a weight: Decaid does both. `preheat` is about the cup warmer, not the group.
 */
const CAPABILITIES: Readonly<Record<MachineModel, readonly Capability[]>> = {
  DE1: [],
  Bengle: ["cupWarmer", "integratedScale", "stopAtWeight", "ledStrip", "scaleCalibration", "preheat", "wakeSchedule"],
};

/** Soaks the coffee until pressure builds up, and then brews at 9 bar until something stops it. */
export const DEFAULT_PROFILE: Profile = {
  version: "2",
  title: "Simple",
  notes: "",
  author: "Ritual",
  beverage_type: "espresso",
  steps: [
    {
      name: "Preinfusion",
      pump: "flow",
      transition: "fast",
      flow: 4,
      exit: { type: "pressure", condition: "over", value: 4 },
      volume: 0,
      seconds: 20,
      temperature: 90,
      sensor: "coffee",
    },
    {
      name: "Pour",
      pump: "pressure",
      transition: "fast",
      pressure: 9,
      volume: 0,
      seconds: 60,
      temperature: 90,
      sensor: "coffee",
    },
  ],
  target_volume: null,
  target_weight: null,
  target_volume_count_start: 1,
  tank_temperature: 0,
};

const DEFAULT_SHOT_SETTINGS: ShotSettings = {
  steamSetting: 0,
  targetSteamTemp: 150,
  targetSteamDuration: 50,
  targetHotWaterTemp: 75,
  targetHotWaterVolume: 50,
  targetHotWaterDuration: 30,
  targetShotVolume: 0,
  groupTemp: 90,
};

/** A tick closer to `to`. */
function approach(from: Celsius, to: number, degreesPerSecond: number): Celsius {
  return celsius(Math.max(from - COOLS_BY * TICK_SECONDS, Math.min(from + degreesPerSecond * TICK_SECONDS, to)));
}

const round = (value: number) => Math.round(value * 1_000) / 1_000;
