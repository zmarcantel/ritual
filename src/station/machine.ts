import { createSignal, createStore, reconcile, until } from "solid-js";
import type { MachineCapabilitiesCapabilitiesItem } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { DeviceId } from "./devices.ts";
import { keepAsking } from "./keep-asking.ts";
import {
  toProfile,
  toReadings,
  toShotSettings,
  toWater,
  type Profile,
  type Readings,
  type ShotSettings,
  type Water,
} from "./machine-messages.ts";
import { isMaking, type MachineState, type Operation } from "./machine-state.ts";
import { isOneOf } from "./one-of.ts";

/** An extra that the machine itself has, rather than something that Decaid does for it. */
export type Capability = MachineCapabilitiesCapabilitiesItem;

/** How the machine can be started, whatever it's to make. */
export type Starting =
  | { readonly type: "fromScreen"; start(what: Operation): Promise<CommandResult> }
  /** Only someone at the machine can start it, by tapping its group head. The machine sees to that, for safety. */
  | { readonly type: "atGroupHead" };

/** The machine that Decaid is connected to. When it comes back after being gone, it's a new one. */
export interface Machine {
  readonly id: DeviceId;
  /** `undefined` until the machine has said. Most machines have none. */
  readonly capabilities: ReadonlySet<Capability> | undefined;
  /** `undefined` when the machine has gone quiet, so that old readings never look live. */
  readonly readings: Readings | undefined;
  /** `undefined` when the machine has gone quiet, too. */
  readonly water: Water | undefined;
  /** This and the profile are `undefined` until Decaid has said. */
  readonly shotSettings: ShotSettings | undefined;
  readonly profile: Profile | undefined;
  /** `atGroupHead` unless we're told otherwise, because a Start button that does nothing is worse than none. */
  readonly starting: Starting;
  /** Stops whatever it's making. This works on every machine, but also wakes one that's asleep. */
  stop(): Promise<CommandResult>;
  sleep(): Promise<CommandResult>;
  wake(): Promise<CommandResult>;
}

/** After this long without a message, the last one no longer counts. A first guess, to check on a real machine. */
export const QUIET_AFTER_MS = 3_000;
/** How long the machine can take to do what it's told. Also a first guess. */
export const CONFIRM_WITHIN_MS = 5_000;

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

/** What Decaid's messages have told us. */
interface Told {
  readings?: Readings;
  water?: Water;
  shotSettings?: ShotSettings;
  profile?: Profile;
}

export function createMachine(transport: Transport, id: DeviceId): Machine & { close(): void } {
  const [told, setTold] = createStore<Told>({});
  const [isLive, setIsLive] = createSignal(false);
  /** How many readings there have been. */
  const [count, setCount] = createSignal(0);
  const [capabilities, setCapabilities] = createSignal<ReadonlySet<Capability>>();
  const [starting, setStarting] = createSignal<Starting>({ type: "atGroupHead" });
  const closed = new AbortController();
  // The same as `count`, but up to date at once.
  let received = 0;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;

  /** Changes only what's different, so that only that is redrawn. */
  function remember<Name extends keyof Told>(name: Name, value: Told[Name] & object): void {
    setTold((draft) => {
      const before = draft[name];
      if (before) reconcile<object, object>(value, null)(before);
      else draft[name] = value;
    });
  }

  function onReadings(readings: Readings): void {
    remember("readings", readings);
    setIsLive(true);
    setCount(++received);
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => setIsLive(false), QUIET_AFTER_MS);
  }

  /** Asks for a state, and waits until the machine's own readings say that it did what was asked. */
  async function request(
    newState: Operation | "idle" | "sleeping",
    isDone: (state: MachineState) => boolean,
  ): Promise<CommandResult> {
    const answer = await transport.request("PUT /api/v1/machine/state/{newState}", { params: { newState } });
    const problem = whyNot(answer);
    if (problem) return problem;
    // What came before the answer may be from before the machine was told.
    const before = received;
    const hasDone = () => count() > before && told.readings && isDone(told.readings.state);
    try {
      await until(hasDone, { timeout: CONFIRM_WITHIN_MS, signal: closed.signal });
      return { type: "done" };
    } catch {
      return { type: "unconfirmed" };
    }
  }

  const start = (what: Operation) => request(what, ({ type }) => type === what);

  const channels = [
    transport.subscribe("ws/v1/machine/snapshot", {
      onMessage: (message) => {
        const readings = toReadings(message);
        if (readings) onReadings(readings);
        else console.error("Decaid sent incomplete readings:", message);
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
      },
    }),
  ];
  const questions = [
    keepAsking(() => askCapabilities(transport), setCapabilities),
    keepAsking(
      () => askGroupHead(transport),
      (hasController) => {
        if (!hasController) setStarting({ type: "fromScreen", start });
      },
    ),
  ];

  return {
    id,
    get capabilities() {
      return capabilities();
    },
    get readings() {
      return isLive() ? told.readings : undefined;
    },
    get water() {
      return isLive() ? told.water : undefined;
    },
    get shotSettings() {
      return told.shotSettings;
    },
    get profile() {
      return told.profile;
    },
    get starting() {
      return starting();
    },
    stop: () => request("idle", (state) => !isMaking(state)),
    sleep: () => request("sleeping", ({ type }) => type === "sleeping"),
    wake: () => request("idle", ({ type }) => type !== "sleeping"),
    close() {
      closed.abort();
      clearTimeout(quietTimer);
      for (const channel of channels) channel.close();
      for (const giveUp of questions) giveUp();
    },
  };
}

async function askCapabilities(transport: Transport): Promise<ReadonlySet<Capability> | undefined> {
  const answer = await transport.request("GET /api/v1/machine/capabilities");
  const found: unknown = answer.type === "ok" ? answer.body?.capabilities : undefined;
  return Array.isArray(found) ? new Set(found.filter((each) => isOneOf(CAPABILITIES, each))) : undefined;
}

/** Whether it has a working group head controller, and so can only be started there. */
async function askGroupHead(transport: Transport): Promise<boolean | undefined> {
  const answer = await transport.request("GET /api/v1/machine/info");
  return answer.type === "ok" ? answer.body?.GHC : undefined;
}
