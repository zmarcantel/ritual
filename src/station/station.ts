import { createSignal, createStore, reconcile, until } from "solid-js";
import type { Routes } from "../../.decaid/routes.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { devicesIn, type Device, type DeviceId, type GrinderId, type ScaleId } from "./devices.ts";
import { askSettings, type GatewayMode, type Settings } from "./settings.ts";
import { createCoffees, type Coffees } from "./coffees.ts";
import { createConnectedGrinder, createGrinderRecords, type Grinder } from "./grinder.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";
import { createHistory, type History } from "./history.ts";
import { createMachine, type Machine } from "./machine.ts";
import { createGuard, type Guard } from "./guard.ts";
import { CONFIRM_WITHIN_MS } from "./live.ts";
import { createScale, listenToScale, type Scale } from "./scale.ts";
import { createDisplay, type Display } from "./display.ts";
import { createCurves, type Curves } from "./curves.ts";
import { toRawOptions, type DecaidOptions, type Options, type TabletBattery } from "./options.ts";
import { createPhone, type Phone } from "./phone.ts";
import { createPhotos, type Photos } from "./photos.ts";
import { createQuestion } from "./question.ts";
import { reconnect, type ReconnectResult } from "./reconnect.ts";
import { createRest, type Rest } from "./rest.ts";
import { createPlugins, type Plugins } from "./plugins.ts";
import { createProfiles, type Profiles } from "./profiles.ts";
import { createSensors, type Sensor } from "./sensors.ts";
import { createRuns, type Runs } from "./runs.ts";
import { createSharedRecipes, type SharedRecipes } from "./shared-recipes.ts";
import { createShots, type Shots } from "./shots.ts";
import { createStore as createKeptStore, type Store } from "./store.ts";
import { textOf } from "./text-of.ts";
import { createVisualizer, type Visualizer } from "./visualizer.ts";

/** The connection to Decaid itself, not to the machine. */
export type Connection =
  /** There hasn't been one yet. */
  | { readonly type: "connecting" }
  /** There was one. The transport keeps trying until there's one again. */
  | { readonly type: "lost" }
  /** Ritual only works in the gateway mode `tracking`. */
  | {
      readonly type: "wrongMode";
      readonly mode: Exclude<GatewayMode, "tracking">;
      /** This changes it for every skin, so only do it when someone asks for it. */
      switchToTracking(): Promise<CommandResult>;
    }
  | { readonly type: "ready" };

/** What Decaid says about itself. Each is `undefined` if it doesn't. */
export interface DecaidInfo {
  /** Such as "0.9.5". */
  readonly version: string | undefined;
  /** Where the tablet is on the network, such as "192.168.1.24". */
  readonly address: string | undefined;
}

/** Everything that Ritual knows about the machine and the other devices. Screens only talk to this, never to Decaid. */
export interface Station {
  readonly connection: Connection;
  /** `undefined` until Decaid has said. */
  readonly decaid: DecaidInfo | undefined;
  /** Every device that Decaid knows, there or not. There are none until the connection is `ready`. */
  readonly devices: readonly Device[];
  /** `undefined` when there isn't one, or when the connection isn't `ready`. */
  readonly machine: Machine | undefined;
  /** The scale under the cup, `undefined` in the same cases. */
  readonly scale: Scale | undefined;
  /** How full each scale's battery last was, in percent, also once it's gone. Only since Ritual was opened. */
  readonly lastBattery: LastBattery;
  /** Every sensor that Decaid has found, whatever it measures. There are none in the same cases. */
  readonly sensors: readonly Sensor[];
  readonly grinder: Grinder;
  readonly shots: Shots;
  /** Steam, hot water, flushes and cleanings. */
  readonly runs: Runs;
  readonly guard: Guard;
  /** Everything that an espresso can be brewed with. */
  readonly profiles: Profiles;
  /** The coffees that somebody has, and their bags. */
  readonly coffees: Coffees;
  /** The shots that Decaid saved. */
  readonly history: History;
  /** Whether the last shot is on visualizer.coffee, for somebody who uses that. */
  readonly visualizer: Visualizer;
  /** Those that every skin can make. */
  readonly recipes: SharedRecipes;
  /** What Ritual itself remembers. */
  readonly store: Store;
  /** What somebody does on their phone for the tablet. */
  readonly phone: Phone;
  /** When the machine sleeps and wakes by itself. */
  readonly rest: Rest;
  readonly display: Display;
  readonly photos: Photos;
  /** From a museum. */
  readonly paintings: Photos;
  /** From somebody's link. */
  readonly linked: Photos;
  readonly curves: Curves;
  /** Whether a shot that nothing would stop is held back and stopped, by Ritual and by Decaid. */
  readonly safety: Safety;
  /** How somebody has set Decaid. */
  readonly options: DecaidOptions;
  readonly plugins: Plugins;
  /** Looks for a device that isn't connected, and connects to it. That can take most of a minute. */
  reconnect(id: DeviceId): Promise<ReconnectResult>;
  /** Stops listening, for good. */
  close(): void;
}

/** One switch for both. It's a setting of Decaid's, so it counts for every skin. */
export interface Safety {
  /** `undefined` until Decaid has said. Ritual acts as if it's on until then. */
  readonly isOn: boolean | undefined;
  turn(isOn: boolean): Promise<CommandResult>;
}

export type LastBattery = Readonly<Record<ScaleId, number>>;

/** Decaid doesn't tell us when its gateway mode, sensors, grinder records or wake-up times change, so we ask this often. */
export const ASK_MODE_EVERY_MS = 30_000;

/** Decaid waits a few seconds for the last drops. */
const DRIPS_WITHIN_MS = 10_000;

const NO_DEVICES: readonly Device[] = [];
const NONE: readonly never[] = [];

export function createStation(transport: Transport): Station {
  const [connection, setConnection] = createSignal<Connection>({ type: "connecting" }, { equals: isSame });
  const [known, setKnown] = createStore<{ devices: readonly Device[] }>({ devices: [] });
  const isForDrinking = () => machine.device?.profile?.isForDrinking !== false;
  const shots = createShots({
    isForDrinking,
    weight: () => scale.device?.readings?.weight,
    recipe: () => machine.device?.recipe,
  });
  const runs = createRuns(() => scale.device?.readings?.weight, isForDrinking);
  const [needsScale, setNeedsScale] = createSignal<boolean>();
  const [told, setTold] = createSignal<{ options: Partial<Options>; battery: TabletBattery | undefined }>(
    { options: {}, battery: undefined },
    // So that asking again doesn't redraw anything when nothing changed.
    { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  const guard = createGuard({
    isOn: () => needsScale() !== false,
    isForDrinking,
    dose: () => machine.device?.recipe?.dose,
    targetYield: () => machine.device?.recipe?.targetYield,
    // Not whether it has said anything yet: one that's connected can be slow at rest, and then a good shot would be stopped.
    hasScale: () => scale.current !== undefined,
    // What Decaid has when nobody changed it.
    shotAhead: () => told().options.shotAhead ?? 1,
    // If that doesn't work, it's told again.
    stop: () => void machine.current?.stop(),
  });
  const machine = createPlace((id: DeviceId) =>
    createMachine(transport, id, {
      onReadings(readings, at) {
        guard.onReadings(readings, at);
        // A few drops of it could reach the puck, and it still isn't a shot.
        if (!guard.isStoppingMistake) shots.onReadings(readings, at);
        runs.onReadings(readings, at);
        rest.onState(readings.state);
      },
      onFollowing(state, shotId) {
        guard.onFollowing(state);
        shots.onFollowing(state, shotId);
      },
      onGone() {
        guard.onGone();
        shots.onGone();
        runs.onGone();
        rest.onGone();
      },
    }),
  );
  const [batteries, setBatteries] = createStore<{ last: Record<ScaleId, number> }>({ last: {} });
  /**
   * If somebody wants it, Decaid refuses to zero during a shot. For Decaid that's also while the last drops fall, and by then the
   * pitcher for the milk can be on the scale.
   */
  async function untilDripped(): Promise<void> {
    if (told().options.keepsZero !== true) return;
    try {
      await until(() => !guard.isLastShotSettling, { timeout: DRIPS_WITHIN_MS });
    } catch {
      // Then Decaid says why not.
    }
  }
  const scale = createPlace((id: ScaleId) => createScale(transport, id, untilDripped));
  const scaleChannel = listenToScale(transport, {
    onReadings(readings, at) {
      guard.onWeight(readings.weight, at);
      shots.onWeight(readings.weight, at);
      const { current } = scale;
      if (!current) return;
      current.receive(readings);
      const { battery } = readings;
      if (battery === undefined) return;
      setBatteries(({ last }) => {
        last[current.id] = battery;
      });
    },
    onGone() {
      guard.onScaleGone();
      scale.current?.forget();
    },
  });
  const [decaid, setDecaid] = createSignal<DecaidInfo | undefined>(undefined, {
    equals: (a, b) => a?.version === b?.version && a?.address === b?.address,
  });
  const decaidQuestion = createQuestion(() => askDecaid(transport), setDecaid);
  const connectedGrinder = createPlace((id: GrinderId) => createConnectedGrinder(transport, id));
  const grinderRecords = createGrinderRecords(transport);
  const sensors = createSensors(transport);
  const profiles = createProfiles(
    transport,
    async (profile, targetYield) =>
      machine.current?.useProfile(profile, targetYield) ?? { type: "refused", reason: "There's no machine." },
  );
  const coffees = createCoffees(transport);
  const recipes = createSharedRecipes(transport);
  const history = createHistory(transport);
  const visualizer = createVisualizer(transport);
  const store = createKeptStore(transport);
  const phone = createPhone(transport);
  const rest = createRest(transport);
  const display = createDisplay(transport);
  const photos = createPhotos(transport, "ritual-photos");
  const paintings = createPhotos(transport, "ritual-paintings");
  const linked = createPhotos(transport, "ritual-linked");
  const curves = createCurves(transport);
  const plugins = createPlugins(transport);
  const isReady = () => connection().type === "ready";

  // Solid applies a change a moment later, and until then a signal still has its old value. So what the code below
  // decides by is in variables of its own.
  let isOpen = false;
  let lastQuestion = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Asks for the settings, now and from then on. */
  async function askAgain(): Promise<Settings | undefined> {
    clearTimeout(timer);
    const question = ++lastQuestion;
    const settings = await askSettings(transport);
    // Another question, or losing the connection, has made this answer old.
    if (question !== lastQuestion) return settings;
    const mode = settings?.gatewayMode;
    if (settings) {
      setNeedsScale(settings.needsScale);
      setTold({ options: settings.options, battery: settings.battery });
    }
    if (mode === "tracking") {
      setConnection({ type: "ready" });
      void sensors.ask();
      void grinderRecords.ask();
      void coffees.ask();
      // It's a few hundred KB, so after this only the Coffee tab asks again. Ritual's own shots are added one by one.
      if (!history.brewedLately) void history.askBrewedLately();
      void decaidQuestion.ask();
      void rest.ask();
      for (const pictures of [photos, paintings, linked]) void pictures.ask();
      store.ask();
    } else if (mode) setConnection({ type: "wrongMode", mode, switchToTracking });
    timer = setTimeout(() => void askAgain(), mode ? ASK_MODE_EVERY_MS : ASK_AGAIN_MS);
    return settings;
  }

  /** Changes a setting of Decaid's, and asks whether it did. */
  async function change(
    body: Routes["POST /api/v1/settings"]["body"],
    isDone: (now: Settings) => boolean,
  ): Promise<CommandResult> {
    const answer = await transport.request("POST /api/v1/settings", { body });
    const problem = whyNot(answer);
    if (problem) return problem;
    if (!isOpen) return { type: "unconfirmed" };
    const settings = await askAgain();
    return { type: settings && isDone(settings) ? "done" : "unconfirmed" };
  }
  const switchToTracking = () => change({ gatewayMode: "tracking" }, (now) => now.gatewayMode === "tracking");
  const safety: Safety = {
    get isOn() {
      return needsScale();
    },
    turn: (isOn) => change({ blockOnNoScale: isOn }, (now) => now.needsScale === isOn),
  };

  const options: DecaidOptions = {
    get now() {
      return told().options;
    },
    get battery() {
      return told().battery;
    },
    change(changes) {
      const names = Object.keys(changes) as (keyof Options)[];
      return change(toRawOptions(changes), (now) => names.every((name) => now.options[name] === changes[name]));
    },
  };

  async function reconnectTo(id: DeviceId): Promise<ReconnectResult> {
    const result = await reconnect(transport, id);
    if (result.type !== "done") return result;
    const isBack = () => known.devices.some((device) => device.id === id && device.state === "connected");
    try {
      // The list comes a moment after the answer.
      await until(isBack, { timeout: CONFIRM_WITHIN_MS });
      return result;
    } catch {
      return { type: "unconfirmed" };
    }
  }

  function showDevices(devices: readonly Device[]): void {
    setKnown((draft) => {
      reconcile({ devices }, "id")(draft);
    });
    const connected = devices.filter(({ state }) => state === "connected");
    machine.put(connected.find(({ type }) => type === "machine")?.id);
    scale.put(connected.filter((device) => device.type === "scale").find(({ isShotScale }) => isShotScale)?.id);
    connectedGrinder.put(connected.find((device) => device.type === "grinder")?.id);
  }

  function stopAsking(): void {
    isOpen = false;
    lastQuestion++;
    clearTimeout(timer);
  }

  function forgetLists(): void {
    sensors.forget();
    decaidQuestion.giveUp();
    profiles.forget();
    grinderRecords.forget();
    coffees.forget();
    history.forget();
    store.forget();
    rest.forget();
    plugins.forget();
    for (const pictures of [photos, paintings, linked]) pictures.forget();
  }

  const grinder: Grinder = {
    get connected() {
      return isReady() ? connectedGrinder.device : undefined;
    },
    get records() {
      return isReady() ? grinderRecords.all : NONE;
    },
    add: grinderRecords.add,
    change: grinderRecords.change,
    remove: grinderRecords.remove,
    restore: grinderRecords.restore,
  };

  const channel = transport.subscribe("ws/v1/devices", {
    onOpen() {
      isOpen = true;
      void askAgain();
    },
    onMessage(message) {
      const devices = devicesIn(message);
      if (!devices) return;
      showDevices(devices);
      // This is the soonest that we can tell that there may be another.
      void sensors.ask();
    },
    onClose() {
      stopAsking();
      setConnection({ type: "lost" });
      // They may have changed by the time that it's back.
      showDevices(NO_DEVICES);
      forgetLists();
    },
  });

  const onVisible = () => {
    if (isOpen && document.visibilityState === "visible") void askAgain();
  };
  document.addEventListener("visibilitychange", onVisible);

  return {
    get connection() {
      return connection();
    },
    get decaid() {
      return isReady() ? decaid() : undefined;
    },
    get devices() {
      // Also in the wrong mode, because setting Ritual up begins there. When the connection is lost, the list is empty.
      return known.devices;
    },
    get machine() {
      return isReady() ? machine.device : undefined;
    },
    get scale() {
      return isReady() ? scale.device : undefined;
    },
    get lastBattery() {
      return batteries.last;
    },
    get sensors() {
      return isReady() ? sensors.all : NONE;
    },
    grinder,
    shots,
    runs,
    guard,
    safety,
    options,
    plugins,
    profiles,
    coffees,
    recipes,
    history,
    visualizer,
    store,
    phone,
    rest,
    display,
    photos,
    paintings,
    linked,
    curves,
    reconnect: reconnectTo,
    close() {
      document.removeEventListener("visibilitychange", onVisible);
      channel.close();
      scaleChannel.close();
      visualizer.close();
      stopAsking();
      machine.put(undefined);
      scale.put(undefined);
      connectedGrinder.put(undefined);
      forgetLists();
    },
  };
}

async function askDecaid(transport: Transport): Promise<DecaidInfo | undefined> {
  const answer = await transport.request("GET /api/v1/info");
  if (answer.type !== "ok") return undefined;
  return { version: textOf(answer.body?.version), address: textOf(answer.body?.localIp) };
}

/** Where there can be one device at a time. Another one, or the same one after it was gone, is made anew. */
function createPlace<Id extends DeviceId, D extends { readonly id: Id; close(): void }>(create: (id: Id) => D) {
  const [device, setDevice] = createSignal<D>();
  let current: D | undefined;
  return {
    get device() {
      return device();
    },
    /** The same as `device`, but up to date at once. It's for what happens with a message, and not for a screen. */
    get current() {
      return current;
    },
    put(id: Id | undefined): void {
      if (id === current?.id) return;
      current?.close();
      current = id && create(id);
      setDevice(() => current);
    },
  };
}

/** Whether nothing changed, so that asking for the mode again doesn't redraw anything. */
function isSame(a: Connection, b: Connection): boolean {
  return a.type === b.type && (a.type !== "wrongMode" || b.type !== "wrongMode" || a.mode === b.mode);
}
