import { createSignal, createStore } from "solid-js";
import type { MachineCapabilitiesCapabilitiesItem } from "../../.decaid/rest.ts";
import type { ShotStateEventState } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { DeviceId } from "./devices.ts";
import { keepAsking } from "./keep-asking.ts";
import { createLive, mergeInto } from "./live.ts";
import {
  toProfile,
  toRecipe,
  toReadings,
  toShotSettings,
  toWater,
  type Profile,
  type Readings,
  type Recipe,
  type ShotSettings,
  type Water,
} from "./machine-messages.ts";
import { isMaking, type MachineState, type Operation } from "./machine-state.ts";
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
  /** This, the profile and the recipe are `undefined` until Decaid has said. */
  readonly shotSettings: ShotSettings | undefined;
  readonly profile: Profile | undefined;
  readonly recipe: Recipe | undefined;
  /** `atGroupHead` unless we're told otherwise, because a Start button that does nothing is worse than none. */
  readonly starting: Starting;
  /** Stops whatever it's making. This works on every machine, but also wakes one that's asleep. */
  stop(): Promise<CommandResult>;
  sleep(): Promise<CommandResult>;
  wake(): Promise<CommandResult>;
}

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
}

/** What has to hear of everything that a machine does, as it comes. */
export interface MachineListener {
  /** `at` is when the machine measured it, in milliseconds. */
  onReadings(readings: Readings, at: number): void;
  /** What Decaid says about the shot that it's following. */
  onFollowing(state: ShotStateEventState): void;
  /** Decaid isn't connected to it any more. */
  onGone(): void;
}

export function createMachine(
  transport: Transport,
  id: DeviceId,
  listener: MachineListener,
): Machine & { close(): void } {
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
        const profile = toProfile(message);
        if (profile) remember("profile", profile);
        const recipe = toRecipe(message);
        if (recipe) remember("recipe", recipe);
      },
    }),
    transport.subscribe("ws/v1/machine/shotState", { onMessage: ({ state }) => listener.onFollowing(state) }),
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
    get shotSettings() {
      return told.shotSettings;
    },
    get profile() {
      return told.profile;
    },
    get recipe() {
      return told.recipe;
    },
    get starting() {
      return starting();
    },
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
    hasGroupHeadController: body.GHC,
  };
}
