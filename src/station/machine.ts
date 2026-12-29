import { createSignal, createStore, untrack } from "solid-js";
import type {
  MachineCapabilitiesCapabilitiesItem,
  Profile as DecaidProfile,
  ProfileStep as DecaidStep,
  WorkflowContextPatch,
  WorkflowPatch,
} from "../../.decaid/rest.ts";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { DeviceId } from "./devices.ts";
import type { ShotId } from "./history.ts";
import { keepAsking } from "./keep-asking.ts";
import { createLive, mergeInto } from "./live.ts";
import {
  toProfile,
  toRecipe,
  toReadings,
  toSettings,
  toShotSettings,
  toWater,
  workflowIn,
  type FlushSettings,
  type HotWaterSettings,
  type MachineSettings,
  type Profile,
  type Readings,
  type Recipe,
  type ShotSettings,
  type SteamSettings,
  type Water,
  type Workflow,
} from "./machine-messages.ts";
import { isMaking, type MachineState, type Operation } from "./machine-state.ts";
import { numberOf } from "./number-of.ts";
import { isOneOf } from "./one-of.ts";
import { timeOf } from "./time-of.ts";
import { textOf } from "./text-of.ts";

/** An extra that the machine itself has, rather than something that Decaid does for it. */
export type Capability = MachineCapabilitiesCapabilitiesItem;

/** How the machine can be started, whatever it's to make. */
export type Starting =
  | { readonly type: "fromScreen"; start(what: Operation): Promise<CommandResult> }
  /** Only someone at the machine can start it, by tapping its group head. The machine sees to that, for safety. */
  | { readonly type: "atGroupHead" };

/** What the machine says about itself. Each is `undefined` if it doesn't. */
export interface MachineInfo {
  /** Such as "DE1Pro". */
  readonly model: string | undefined;
  readonly firmware: string | undefined;
  readonly serialNumber: string | undefined;
  /** It fills its own tank. */
  readonly hasRefillKit: boolean;
}

/** The machine that Decaid is connected to. When it comes back after being gone, it's a new one. */
export interface Machine {
  readonly id: DeviceId;
  /** `undefined` until the machine has said. Most machines have none. */
  readonly capabilities: ReadonlySet<Capability> | undefined;
  /** `undefined` until the machine has said. */
  readonly info: MachineInfo | undefined;
  /** `undefined` when the machine has gone quiet, so that old readings never look live. */
  readonly readings: Readings | undefined;
  /** `undefined` when the machine has gone quiet, too. */
  readonly water: Water | undefined;
  /** Changes `refillLevel`, in whole millimeters. Decaid keeps it for this machine, and it counts in every skin. */
  refillAt(level: number): Promise<CommandResult>;
  /** This, the profile and the recipe are `undefined` until Decaid has said. */
  readonly shotSettings: ShotSettings | undefined;
  readonly profile: Profile | undefined;
  readonly recipe: Recipe | undefined;
  /** To keep while something else takes its place, and give back to `load`. */
  readonly loaded: LoadedProfile | undefined;
  load(before: LoadedProfile): Promise<CommandResult>;
  /** How it makes steam and hot water, and flushes. `undefined` until Decaid has said. */
  readonly settings: MachineSettings | undefined;
  /** What isn't in it stays as it is. */
  changeSettings(change: SettingsChange): Promise<CommandResult>;
  /** Changes some of the recipe, for every shot from now on. The temperature moves all of the profile's steps by as much. */
  changeRecipe(change: RecipeOrder): Promise<CommandResult>;
  /** Says which coffee is in the next shots, and what grinds it. What isn't in it stays as it is. */
  brewWith(what: BrewsWith): Promise<CommandResult>;
  /** `atGroupHead` unless we're told otherwise, because a Start button that does nothing is worse than none. */
  readonly starting: Starting;
  /** Stops whatever it's making. This works on every machine, but also wakes one that's asleep. */
  stop(): Promise<CommandResult>;
  sleep(): Promise<CommandResult>;
  wake(): Promise<CommandResult>;
}

/** All that the machine brews with, as Decaid wants it back. */
export interface LoadedProfile {
  readonly profile: DecaidProfile;
  /** In grams. */
  readonly targetYield: number | undefined;
  /** Left as they are if they aren't here. */
  readonly dose?: number | undefined;
  /** `null` when nobody knows what this grinder should be at. */
  readonly grind?: string | null | undefined;
}

/** Which coffee it brews. Decaid saves that with every shot. */
export interface CoffeeInUse {
  readonly id: string;
  readonly name: string;
  readonly roaster: string;
  readonly bagId: string | undefined;
}

/** Which grinder, and which burrs. Decaid saves that with every shot too. */
export interface GrinderInUse {
  readonly id: string;
  readonly name: string;
  /** For other skins, such as "63mm conical". */
  readonly burrs: string;
  readonly burrsId: string;
}

/** `null` is for none any more. */
export interface BrewsWith {
  readonly coffee?: CoffeeInUse | null;
  readonly grinder?: GrinderInUse | null;
}

/** What isn't in it stays as it is. */
export type RecipeChange = { readonly [Name in keyof Recipe]?: NonNullable<Recipe[Name]> };
/** `null` is for another grinder, where the number of the one before means nothing. */
export type RecipeOrder = Omit<RecipeChange, "grind"> & { readonly grind?: string | null };

export interface SettingsChange {
  readonly steam?: Partial<SteamSettings>;
  readonly hotWater?: Partial<HotWaterSettings>;
  readonly flush?: Partial<FlushSettings>;
}
/** The machine's own count of hot water goes no further, and Decaid would silently ask for something else. */
export const MOST_HOT_WATER_ML = 255;

/** After this long without a message, the last one no longer counts. A first guess, to check on a real machine. */
export const QUIET_AFTER_MS = 3_000;

// With a Record, it doesn't compile when Decaid gets a new one and it's missing here.
const CAPABILITIES: Readonly<Record<Capability, true>> = {
  cupWarmer: true,
  integratedScale: true,
  ledStrip: true,
  stopAtWeight: true,
  scaleCalibration: true,
  preheat: true,
  wakeSchedule: true,
};

/** What we've been told besides the readings. */
interface Told {
  water?: Water;
  shotSettings?: ShotSettings;
  profile?: Profile;
  recipe?: Recipe;
  settings?: MachineSettings;
}

/** What has to hear of everything that a machine does, as it comes. */
export interface MachineListener {
  /** `at` is when the machine measured it, in milliseconds. */
  onReadings(readings: Readings, at: number): void;
  /** What Decaid says about the shot that it's following. */
  onFollowing(state: ShotStateEventState, shotId: ShotId | undefined): void;
  /** Decaid isn't connected to it any more. */
  onGone(): void;
}

export function createMachine(
  transport: Transport,
  id: DeviceId,
  listener: MachineListener,
): Machine & {
  /** From now on, it brews with this one, and this much if it says so. */
  useProfile(profile: DecaidProfile, targetYield: number | undefined): Promise<CommandResult>;
  close(): void;
} {
  const readings = createLive<Readings>(QUIET_AFTER_MS);
  const [told, setTold] = createStore<Told>({});
  const [capabilities, setCapabilities] = createSignal<ReadonlySet<Capability>>();
  const [info, setInfo] = createSignal<MachineInfo>();
  const [starting, setStarting] = createSignal<Starting>({ type: "atGroupHead" });

  function remember<Name extends keyof Told>(name: Name, value: Told[Name] & object): void {
    setTold((draft) => {
      mergeInto(draft, name, value);
    });
  }

  /** As Decaid sent it, because changing one step means sending all of it back. */
  let original: DecaidProfile | undefined;
  function rememberWorkflow(workflow: Workflow): void {
    const profile = toProfile(workflow);
    if (profile) {
      original = workflow.profile as DecaidProfile;
      remember("profile", profile);
    }
    const recipe = toRecipe(workflow);
    const { targetYield, temperature } = told.recipe ?? { targetYield: undefined, temperature: undefined };
    // A cleaning takes the recipe's place, but nobody should see how hot it is and take that for their coffee's.
    remember("recipe", profile?.isForDrinking === false ? { ...recipe, targetYield, temperature } : recipe);
    const settings = toSettings(workflow);
    if (settings) remember("settings", settings);
  }

  /** How often Decaid has announced it. */
  let announced = 0;
  async function changeWorkflow(body: WorkflowPatch): Promise<CommandResult> {
    const before = announced;
    const answer = await transport.request("PUT /api/v1/workflow", { body });
    const problem = whyNot(answer);
    if (problem) return problem;
    // It's announced too, and until then the old one would still be on screen. But answers can overtake each other, and
    // announcements can't. So once there was one, an answer could only bring back something older.
    if (answer.type === "ok" && answer.body && announced === before) rememberWorkflow(answer.body);
    return { type: "done" };
  }

  /** Asks for a state, and waits until the machine's own readings say that it did what was asked. */
  async function request(
    newState: Operation | "idle" | "sleeping",
    isDone: (state: MachineState) => boolean,
  ): Promise<CommandResult> {
    const answer = await transport.request("PUT /api/v1/machine/state/{newState}", { params: { newState } });
    return whyNot(answer) ?? readings.confirm(({ state }) => isDone(state));
  }

  const start = (what: Operation) => request(what, ({ type }) => type === what);

  const channels = [
    transport.subscribe("ws/v1/machine/snapshot", {
      onMessage: (message) => {
        const latest = toReadings(message);
        if (!latest) return console.error("Decaid sent incomplete readings:", message);
        readings.receive(latest);
        listener.onReadings(latest, timeOf(message.timestamp));
      },
    }),
    transport.subscribe("ws/v1/machine/waterLevels", {
      onMessage: (message) => {
        const water = toWater(message);
        if (water) remember("water", water);
      },
    }),
    transport.subscribe("ws/v1/machine/shotSettings", {
      onMessage: (message) => {
        const shotSettings = toShotSettings(message);
        if (shotSettings) remember("shotSettings", shotSettings);
      },
    }),
    // There's no way to ask the machine for its profile. But Decaid gives it the one in its workflow, and announces that.
    transport.subscribe("ws/v1/app/events", {
      onMessage: (message) => {
        const workflow = workflowIn(message);
        if (!workflow) return;
        announced++;
        rememberWorkflow(workflow);
      },
    }),
    transport.subscribe("ws/v1/machine/shotState", {
      onMessage: ({ state, shotId }) => listener.onFollowing(state, (shotId as ShotId | null | undefined) ?? undefined),
    }),
  ];
  const questions = [
    keepAsking(() => askCapabilities(transport), setCapabilities),
    keepAsking(
      () => askInfo(transport),
      ({ hasGroupHeadController, ...info }) => {
        setInfo(info);
        if (!hasGroupHeadController) setStarting({ type: "fromScreen", start });
      },
    ),
  ];

  return {
    id,
    get capabilities() {
      return capabilities();
    },
    get info() {
      return info();
    },
    get readings() {
      return readings.latest;
    },
    get water() {
      return readings.latest && told.water;
    },
    async refillAt(refillLevel) {
      const answer = await transport.request("POST /api/v1/machine/waterLevels", { body: { refillLevel } });
      const problem = whyNot(answer);
      if (problem) return problem;
      const level = untrack(() => told.water?.level);
      // The machine only says so with its next level, and until then the old one would come back on screen.
      if (level !== undefined) remember("water", { level, refillLevel });
      return { type: "done" };
    },
    get shotSettings() {
      return told.shotSettings;
    },
    get profile() {
      return told.profile;
    },
    get recipe() {
      return told.recipe;
    },
    get loaded() {
      return original && { profile: original, targetYield: told.recipe?.targetYield };
    },
    load({ profile, targetYield = 0, dose, grind }) {
      const context: WorkflowContextPatch = { targetYield };
      if (dose !== undefined) context.targetDoseWeight = dose;
      if (grind !== undefined) context.grinderSetting = grind;
      return changeWorkflow({ profile: toSend(profile), context });
    },
    get settings() {
      return told.settings;
    },
    get starting() {
      return starting();
    },
    changeSettings({ steam, hotWater, flush }) {
      const { settings } = told;
      // It wants all of what's about hot water, or about flushing.
      if (!settings) return Promise.resolve({ type: "unreachable" });
      const body: WorkflowPatch = {};
      if (steam) body.steamSettings = timed({ ...settings.steam, ...steam });
      if (flush) body.rinseData = timed({ ...settings.flush, ...flush });
      if (hotWater) {
        const all = { ...settings.hotWater, ...hotWater };
        body.hotWaterData = { ...timed(all), volume: Math.min(MOST_HOT_WATER_ML, Math.round(all.volume)) };
      }
      return changeWorkflow(body);
    },
    changeRecipe({ dose, targetYield, grind, temperature }) {
      if (told.profile?.isForDrinking === false && (targetYield !== undefined || temperature !== undefined)) {
        return Promise.resolve({ type: "refused", reason: "A cleaning is loaded." });
      }
      const context: WorkflowContextPatch = {};
      if (dose !== undefined) context.targetDoseWeight = dose;
      if (targetYield !== undefined) context.targetYield = targetYield;
      if (grind !== undefined) context.grinderSetting = grind;
      const body: WorkflowPatch = { context };
      if (temperature !== undefined && original) body.profile = toSend(atTemperature(original, temperature));
      return changeWorkflow(body);
    },
    brewWith({ coffee, grinder }) {
      const context: WorkflowContextPatch = {};
      // Decaid only has a place for the bag, and a shot without one would only have a name, which can change.
      const ritual: Record<string, string | null> = {};
      if (coffee !== undefined) {
        context.beanBatchId = coffee?.bagId ?? null;
        context.coffeeName = coffee?.name ?? null;
        context.coffeeRoaster = coffee?.roaster ?? null;
        ritual.coffeeId = coffee?.id ?? null;
        // Another app that changes the coffee leaves the id as it is, and this tells.
        ritual.coffeeName = coffee?.name ?? null;
      }
      if (grinder !== undefined) {
        context.grinderId = grinder?.id ?? null;
        context.grinderModel = grinder?.name ?? null;
        context.grinderBurrs = grinder?.burrs || null;
        ritual.burrsId = grinder?.burrsId ?? null;
        ritual.grinderModel = grinder?.name ?? null;
        ritual.grinderBurrs = grinder?.burrs || null;
      }
      return changeWorkflow({ context: { ...context, extras: { ritual } } });
    },
    useProfile: (profile, targetYield) =>
      changeWorkflow({ profile: toSend(profile), ...(targetYield === undefined ? {} : { context: { targetYield } }) }),
    stop: () => request("idle", (state) => !isMaking(state)),
    sleep: () => request("sleeping", ({ type }) => type === "sleeping"),
    wake: () => request("idle", ({ type }) => type !== "sleeping"),
    close() {
      listener.onGone();
      for (const channel of channels) channel.close();
      readings.close();
      for (const giveUp of questions) giveUp();
    },
  };
}

/** Decaid only takes whole degrees and seconds. */
const timed = ({ temperature, flow, seconds }: SteamSettings) => ({
  targetTemperature: Math.round(temperature),
  flow,
  duration: Math.round(seconds),
});

/** All of its steps warmer or cooler, by what brings the first to `temperature`. */
export function atTemperature(profile: DecaidProfile, temperature: number): DecaidProfile {
  const by = temperature - (numberOf(profile.steps[0]?.temperature) ?? temperature);
  const steps = profile.steps.map((step) => ({ ...step, temperature: step.temperature + by }));
  return { ...profile, steps };
}

/** Decaid says `null` for what a step doesn't have, such as a limiter, but its API only takes that back by leaving it out. */
export function toSend(profile: DecaidProfile): DecaidProfile {
  const withoutNulls = (step: DecaidStep) =>
    Object.fromEntries(Object.entries(step).filter(([, value]) => value !== null)) as unknown as DecaidStep;
  return { ...profile, steps: profile.steps.map(withoutNulls) };
}

async function askCapabilities(transport: Transport): Promise<ReadonlySet<Capability> | undefined> {
  const answer = await transport.request("GET /api/v1/machine/capabilities");
  const found: unknown = answer.type === "ok" ? answer.body?.capabilities : undefined;
  return Array.isArray(found) ? new Set(found.filter((each) => isOneOf(CAPABILITIES, each))) : undefined;
}

/** With a working group head controller, it can only be started there. An answer that doesn't say so isn't one yet. */
async function askInfo(
  transport: Transport,
): Promise<(MachineInfo & { readonly hasGroupHeadController: boolean }) | undefined> {
  const answer = await transport.request("GET /api/v1/machine/info");
  const body = answer.type === "ok" ? answer.body : undefined;
  if (typeof body?.GHC !== "boolean") return undefined;
  return {
    model: textOf(body.model),
    firmware: textOf(body.version),
    serialNumber: textOf(body.serialNumber),
    hasRefillKit: (body.extra as { readonly refillKit?: unknown } | undefined)?.refillKit === true,
    hasGroupHeadController: body.GHC,
  };
}
