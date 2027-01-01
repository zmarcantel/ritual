import { createSignal, createStore, flush, reconcile } from "solid-js";
import { vi } from "vitest";
import type { CommandResult } from "../src/station/command.ts";
import type { EarlierList } from "../src/station/earlier.ts";
import type { DeviceId, ScaleId } from "../src/station/devices.ts";
import type { Operation } from "../src/station/machine-state.ts";
import type { BagId, CoffeeId } from "../src/station/coffees.ts";
import type { BrewsWith, LoadedProfile, SettingsChange, Starting } from "../src/station/machine.ts";
import type { GrinderRecordId, RitualGrinder } from "../src/station/grinder.ts";
import type { BagLook } from "../src/station/bag-look.ts";
import type { ProfileId } from "../src/station/profiles.ts";
import type { PhotoId } from "../src/station/photos.ts";
import type { WakeUpId } from "../src/station/rest.ts";
import type { Connection, Station } from "../src/station/station.ts";

type AnyFunction = (...args: never[]) => unknown;
/** Has a `type` that says which of several variants it is, like an enum in Rust. */
type Variant = { readonly type: string };
/** Has no parts of its own to change. An id is text too. */
type Whole =
  string | number | boolean | undefined | AnyFunction | ReadonlySet<unknown> | LoadedProfile | RitualGrinder | BagLook;

/** What there is to know in `T`, so without its commands. */
type Data<T> = T extends Whole
  ? T
  : T extends readonly (infer Item)[]
    ? readonly Data<Item>[]
    : { readonly [Name in keyof T as T[Name] extends AnyFunction ? never : Name]: Data<T[Name]> };

/** Some of `T`. A variant or a list is always given as a whole, because half of one means nothing. */
type Some<T> = T extends Whole | Variant | readonly unknown[] ? T : { readonly [Name in keyof T]?: Some<T[Name]> };

/** Everything that a Station can say. It follows from the real one's type, so it can't fall behind. */
export type StationData = Data<Station>;
type Machine = NonNullable<Station["machine"]>;
type Change = Some<StationData>;

const DEFAULTS = {
  connection: { type: "ready" },
  decaid: { version: "0.9.5", address: "192.168.1.24" },
  lastBattery: {},
  devices: [],
  machine: {
    id: "machine" as DeviceId,
    capabilities: new Set(),
    info: { model: "DE1Pro", firmware: "1352", serialNumber: "4127" },
    hasRefillKit: false,
    extras: { refillKit: "auto", steamPurge: "atOnce" },
    update: undefined,
    readings: {
      state: { type: "ready" },
      pressure: 0,
      targetPressure: 0,
      flow: 0,
      targetFlow: 0,
      groupTemperature: 93,
      targetGroupTemperature: 93,
      mixTemperature: 93,
      targetMixTemperature: 93,
      steamTemperature: 150,
      profileStep: 0,
    },
    water: { level: 30, refillLevel: 5 },
    shotSettings: {
      steam: { temperature: 150, duration: 50 },
      hotWater: { temperature: 75, volume: 50, duration: 30 },
    },
    profile: { title: "A profile", isForDrinking: true, steps: [{ name: "Preinfusion" }, { name: "Pour" }] },
    recipe: { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 },
    loaded: undefined,
    settings: {
      steam: { temperature: 150, flow: 0.8, seconds: 50 },
      hotWater: { temperature: 75, flow: 10, volume: 50, seconds: 30 },
      flush: { temperature: 90, flow: 6, seconds: 10 },
    },
    starting: { type: "atGroupHead" },
  },
  scale: { id: "scale" as ScaleId, firmware: undefined, readings: { weight: 0, flow: 0, battery: undefined } },
  sensors: [],
  // Lifted, or every shot for a drink with milk would wait for that.
  shots: { latest: undefined, previous: undefined, isCupLifted: true },
  runs: { latest: undefined },
  store: { all: {} },
  phone: {},
  guard: { stopped: undefined, isScaleFlaky: false, cup: "onScale", isLastShotSettling: false },
  safety: { isOn: true },
  options: {
    now: {
      scaleAsleep: "disconnect",
      keepsZero: false,
      shotAhead: 1,
      waterAhead: 0.3,
      weighsWater: true,
      charging: "disabled",
      pausesAtNight: false,
      bedtime: 22 * 60,
      morning: 7 * 60,
      dimsWhenLow: true,
      updatesItself: true,
    },
    battery: { percent: 80, isCharging: true },
  },
  plugins: { all: undefined },
  rest: { wakeUps: [], sleepsAfter: 30, sleeps: undefined },
  display: {},
  photos: { all: [] },
  paintings: { all: [] },
  linked: { all: [] },
  curves: { all: undefined },
  profiles: { all: undefined, forCleaning: undefined },
  coffees: { all: undefined, removed: [] },
  recipes: {},
  history: {
    of: {},
    ratings: {},
    brewedLately: undefined,
    all: undefined,
    earlier: { list: undefined, course: undefined },
  },
  visualizer: { latest: undefined },
  grinder: {
    connected: undefined,
    records: [],
  },
} as const satisfies StationData;

/** Every command, which does nothing but say that it's done. A test can have one say something else. */
function createCommands() {
  const command = <Args extends unknown[] = []>() =>
    vi.fn<(...args: Args) => Promise<CommandResult>>(async () => ({ type: "done" }));
  return {
    start: command<[what: Operation]>(),
    stop: command(),
    sleep: command(),
    wake: command(),
    tare: command(),
    changeRecipe: command<Parameters<Machine["changeRecipe"]>>(),
    changeSettings: command<[change: SettingsChange]>(),
    keep: command<[name: string, value: object]>(),
    listenToPhone: vi.fn<Station["phone"]["listen"]>(() => () => {}),
    refillAt: command<[level: number]>(),
    askProfiles: vi.fn<() => Promise<void>>(async () => {}),
    useProfile: command<[id: ProfileId]>(),
    brewWith: command<[what: BrewsWith]>(),
    askCoffees: vi.fn<() => Promise<void>>(async () => {}),
    addCoffee: vi.fn<Station["coffees"]["add"]>(async () => ({ type: "added", id: "new" as CoffeeId })),
    removeLooks: command(),
    changeLook: command<Parameters<Station["coffees"]["changeLook"]>>(),
    changeCoffee: command<Parameters<Station["coffees"]["change"]>>(),
    removeCoffee: command<[id: CoffeeId]>(),
    restoreCoffee: command<[id: CoffeeId]>(),
    addBag: vi.fn<Station["coffees"]["addBag"]>(async () => ({ type: "added", id: "new bag" as BagId })),
    changeBag: command<Parameters<Station["coffees"]["changeBag"]>>(),
    takeFrom: command<Parameters<Station["coffees"]["takeFrom"]>>(),
    askRecipes: vi.fn<Station["recipes"]["ask"]>(async () => []),
    saveRecipe: command<Parameters<Station["recipes"]["save"]>>(),
    removeRecipe: command<Parameters<Station["recipes"]["remove"]>>(),
    addGrinder: vi.fn<Station["grinder"]["add"]>(async () => ({ type: "added", id: "new grinder" as GrinderRecordId })),
    changeGrinder: command<Parameters<Station["grinder"]["change"]>>(),
    removeGrinder: command<[id: GrinderRecordId]>(),
    restoreGrinder: command<[id: GrinderRecordId]>(),
    whenNothingLands: vi.fn<Station["guard"]["whenNothingLands"]>(),
    stopsMistakes: vi.fn<Station["guard"]["stopsMistakes"]>(),
    askHistory: vi.fn<Station["history"]["ask"]>(async () => {}),
    askLatest: vi.fn<Station["history"]["askLatest"]>(async () => []),
    addBrewed: vi.fn<Station["history"]["addBrewed"]>(),
    askBrewedLately: vi.fn<Station["history"]["askBrewedLately"]>(async () => {}),
    askAllShots: vi.fn<Station["history"]["askAll"]>(async () => {}),
    askEarlier: vi.fn<Station["history"]["earlier"]["ask"]>(async () => {}),
    askMoreEarlier: vi.fn<Station["history"]["earlier"]["askMore"]>(async () => {}),
    askCourse: vi.fn<Station["history"]["earlier"]["askCourse"]>(async () => {}),
    note: vi.fn<Station["history"]["note"]>(async () => {}),
    followUpload: vi.fn<Station["visualizer"]["follow"]>(async () => {}),
    load: command<[before: LoadedProfile]>(),
    switchToTracking: command(),
    addWakeUp: vi.fn<Station["rest"]["add"]>(async () => ({ type: "added", id: "new wake-up" as WakeUpId })),
    changeWakeUp: command<Parameters<Station["rest"]["change"]>>(),
    removeWakeUp: command<[id: WakeUpId]>(),
    sleepAfter: command<[minutes: number]>(),
    touched: vi.fn<Station["rest"]["touched"]>(),
    brightness: vi.fn<Station["display"]["brightness"]>().mockResolvedValue(100),
    setBrightness: vi.fn<Station["display"]["setBrightness"]>().mockResolvedValue(undefined),
    keepOn: vi.fn<Station["display"]["keepOn"]>(),
    askCurves: vi.fn<Station["curves"]["ask"]>(async () => {}),
    addPhoto: vi.fn<Station["photos"]["add"]>(async () => ({ type: "added", id: "new photo" as PhotoId })),
    removePhoto: command<[id: PhotoId]>(),
    readPhoto: vi.fn<Station["photos"]["read"]>(async (id) => `data:image/jpeg;base64,${id}`),
    changeOptions: command<Parameters<Station["options"]["change"]>>(),
    changeExtras: command<Parameters<Machine["changeExtras"]>>(),
    askPlugins: vi.fn<Station["plugins"]["ask"]>(async () => {}),
    turnPlugin: command<Parameters<Station["plugins"]["turn"]>>(),
    pluginValues: vi.fn<Station["plugins"]["values"]>(async () => ({})),
    changePlugin: command<Parameters<Station["plugins"]["change"]>>(),
    turnSafety: command<[isOn: boolean]>(),
    reconnect: vi.fn<Station["reconnect"]>(async () => ({ type: "done" })),
  };
}

export interface FakeStation extends Station {
  /** What the screen asked for. */
  readonly commands: ReturnType<typeof createCommands>;
  /**
   * Changes what it says, at once, and leaves alone what isn't mentioned. `{ scale: undefined }` takes the scale away, and
   * `{ scale: {} }` brings back one as it was at first.
   */
  change(change: Change): void;
}

/**
 * A Station that says whatever a test tells it to, for tests of what's on screen. There's no Decaid, no time and no logic
 * behind it, so a command changes nothing by itself. It starts with a DE1 that's ready, and a scale.
 */
export function createFakeStation(change: Change = {}): FakeStation {
  let now = merge(DEFAULTS, change, DEFAULTS) as StationData;
  // A store changes the objects it's given. Without a copy, those would be the defaults, and so every later station's.
  const [data, setData] = createStore<{ now: StationData }>({ now: structuredClone(now) });
  // The real Station has new ones each time, and these are kept or passed on, so they must not change in place.
  const [shots, setShots] = createSignal(structuredClone(now.shots));
  const [profiles, setProfiles] = createSignal(structuredClone(now.profiles));
  const [coffees, setCoffees] = createSignal(structuredClone(now.coffees));
  const [history, setHistory] = createSignal(structuredClone(now.history));
  const [runs, setRuns] = createSignal(structuredClone(now.runs));
  const [kept, setKept] = createSignal(structuredClone(now.store));
  const commands = createCommands();
  const { changeRecipe, changeSettings, keep, askProfiles, useProfile } = commands;
  const { start, stop, sleep, wake, tare, switchToTracking, turnSafety, reconnect } = commands;

  // The rules below are the real Station's too, so that a test can't show a screen what it would never get.
  const isReady = () => data.now.connection.type === "ready";

  const machine: Station["machine"] = {
    get id() {
      return data.now.machine?.id ?? DEFAULTS.machine.id;
    },
    get capabilities() {
      return data.now.machine?.capabilities;
    },
    get info() {
      return data.now.machine?.info;
    },
    get hasRefillKit() {
      return data.now.machine?.hasRefillKit === true;
    },
    get extras() {
      return data.now.machine?.extras;
    },
    get update() {
      return data.now.machine?.update;
    },
    changeExtras: commands.changeExtras,
    get readings() {
      return data.now.machine?.readings;
    },
    get water() {
      return data.now.machine?.readings && data.now.machine.water;
    },
    get shotSettings() {
      return data.now.machine?.shotSettings;
    },
    get profile() {
      return data.now.machine?.profile;
    },
    get recipe() {
      return data.now.machine?.recipe;
    },
    get starting(): Starting {
      return data.now.machine?.starting.type === "fromScreen" ? { type: "fromScreen", start } : { type: "atGroupHead" };
    },
    get settings() {
      return data.now.machine?.settings;
    },
    get loaded() {
      return data.now.machine?.loaded;
    },
    load: commands.load,
    brewWith: commands.brewWith,
    changeRecipe,
    changeSettings,
    refillAt: commands.refillAt,
    stop,
    sleep,
    wake,
  };
  const scale: Station["scale"] = {
    get id() {
      return data.now.scale?.id ?? DEFAULTS.scale.id;
    },
    get firmware() {
      return data.now.scale?.firmware;
    },
    get readings() {
      return data.now.scale?.readings;
    },
    tare,
  };

  return {
    get connection(): Connection {
      const { connection } = data.now;
      return connection.type === "wrongMode"
        ? { type: "wrongMode", mode: connection.mode, switchToTracking }
        : { type: connection.type };
    },
    get decaid() {
      return isReady() ? data.now.decaid : undefined;
    },
    get shots() {
      return shots();
    },
    get runs() {
      return runs();
    },
    store: {
      get all() {
        return kept().all;
      },
      keep,
    },
    phone: { listen: commands.listenToPhone },
    get guard() {
      return { ...data.now.guard, whenNothingLands: commands.whenNothingLands, stopsMistakes: commands.stopsMistakes };
    },
    profiles: {
      get all() {
        return profiles().all;
      },
      get forCleaning() {
        return profiles().forCleaning;
      },
      ask: askProfiles,
      use: useProfile,
      whole: () => undefined,
    },
    recipes: { ask: commands.askRecipes, save: commands.saveRecipe, remove: commands.removeRecipe },
    coffees: {
      get all() {
        return coffees().all;
      },
      get removed() {
        return coffees().removed;
      },
      ask: commands.askCoffees,
      add: commands.addCoffee,
      change: commands.changeCoffee,
      changeLook: commands.changeLook,
      removeLooks: commands.removeLooks,
      remove: commands.removeCoffee,
      restore: commands.restoreCoffee,
      addBag: commands.addBag,
      changeBag: commands.changeBag,
      takeFrom: commands.takeFrom,
    },
    history: {
      get brewedLately() {
        return history().brewedLately;
      },
      askLatest: commands.askLatest,
      addBrewed: commands.addBrewed,
      askBrewedLately: commands.askBrewedLately,
      get all() {
        return history().all;
      },
      askAll: commands.askAllShots,
      get of() {
        return history().of;
      },
      get ratings() {
        return history().ratings;
      },
      earlier: {
        get list() {
          // Copied, so its profiles can be changed as Decaid's types say.
          return history().earlier.list as EarlierList | undefined;
        },
        get course() {
          return history().earlier.course;
        },
        ask: commands.askEarlier,
        askMore: commands.askMoreEarlier,
        askCourse: commands.askCourse,
      },
      ask: commands.askHistory,
      note: commands.note,
    },
    visualizer: {
      get latest() {
        return data.now.visualizer.latest;
      },
      follow: commands.followUpload,
    },
    safety: {
      get isOn() {
        return data.now.safety.isOn;
      },
      turn: turnSafety,
    },
    options: {
      get now() {
        return data.now.options.now;
      },
      get battery() {
        return data.now.options.battery;
      },
      change: commands.changeOptions,
    },
    plugins: {
      get all() {
        return data.now.plugins.all;
      },
      ask: commands.askPlugins,
      turn: commands.turnPlugin,
      values: commands.pluginValues,
      change: commands.changePlugin,
    },
    rest: {
      get wakeUps() {
        return data.now.rest.wakeUps;
      },
      get sleepsAfter() {
        return data.now.rest.sleepsAfter;
      },
      get sleeps() {
        return data.now.rest.sleeps;
      },
      add: commands.addWakeUp,
      change: commands.changeWakeUp,
      remove: commands.removeWakeUp,
      sleepAfter: commands.sleepAfter,
      touched: commands.touched,
    },
    display: {
      brightness: commands.brightness,
      setBrightness: commands.setBrightness,
      keepOn: commands.keepOn,
    },
    photos: {
      get all() {
        return data.now.photos.all;
      },
      add: commands.addPhoto,
      remove: commands.removePhoto,
      read: commands.readPhoto,
    },
    paintings: {
      get all() {
        return data.now.paintings.all;
      },
      add: commands.addPhoto,
      remove: commands.removePhoto,
      read: commands.readPhoto,
    },
    linked: {
      get all() {
        return data.now.linked.all;
      },
      add: commands.addPhoto,
      remove: commands.removePhoto,
      read: commands.readPhoto,
    },
    curves: {
      get all() {
        return data.now.curves.all;
      },
      ask: commands.askCurves,
    },
    get lastBattery() {
      return data.now.lastBattery;
    },
    get devices() {
      return data.now.devices;
    },
    get machine() {
      return isReady() && data.now.machine ? machine : undefined;
    },
    get scale() {
      return isReady() && data.now.scale ? scale : undefined;
    },
    get sensors() {
      return isReady() ? data.now.sensors : [];
    },
    grinder: {
      get connected() {
        return isReady() ? data.now.grinder.connected : undefined;
      },
      get records() {
        return isReady() ? data.now.grinder.records : [];
      },
      add: commands.addGrinder,
      change: commands.changeGrinder,
      remove: commands.removeGrinder,
      restore: commands.restoreGrinder,
    },
    reconnect,
    close() {},
    commands,
    change(change) {
      now = merge(now, change, DEFAULTS) as StationData;
      setShots(structuredClone(now.shots));
      setRuns(structuredClone(now.runs));
      // A new one would mean that Decaid answered again, and what a test changed since then would be gone.
      if (change.store) setKept(structuredClone(now.store));
      setProfiles(structuredClone(now.profiles));
      setCoffees(structuredClone(now.coffees));
      setHistory(structuredClone(now.history));
      setData((draft) => {
        reconcile({ now: structuredClone(now) }, "id")(draft);
      });
      flush();
    },
  };
}

type Parts = Readonly<Record<string, unknown>>;
const hasParts = (value: unknown): value is Parts =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Set) && !("type" in value);

/** `before` with `change` made to it. What wasn't there before starts from `first`. */
function merge(before: unknown, change: unknown, first: unknown): unknown {
  if (!hasParts(change)) return change;
  const base = hasParts(before) ? before : hasParts(first) ? first : {};
  const firstParts = hasParts(first) ? first : {};
  const changed = Object.entries(change).map(([name, part]) => [name, merge(base[name], part, firstParts[name])]);
  return { ...base, ...Object.fromEntries(changed) };
}
