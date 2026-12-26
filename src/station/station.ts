import { createSignal, createStore, reconcile } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { devicesIn, type Device, type DeviceId, type GrinderId, type ScaleId } from "./devices.ts";
import { askGatewayMode, type GatewayMode } from "./gateway-mode.ts";
import { createConnectedGrinder, createGrinderRecords, type Grinder } from "./grinder.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";
import { createMachine, type Machine } from "./machine.ts";
import { createScale, type Scale } from "./scale.ts";
import { createSensors, type Sensor } from "./sensors.ts";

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

/** Everything that Ritual knows about the machine and the other devices. Screens only talk to this, never to Decaid. */
export interface Station {
  readonly connection: Connection;
  /** Every device that Decaid knows, there or not. There are none until the connection is `ready`. */
  readonly devices: readonly Device[];
  /** `undefined` when there isn't one, or when the connection isn't `ready`. */
  readonly machine: Machine | undefined;
  /** The scale under the cup, `undefined` in the same cases. */
  readonly scale: Scale | undefined;
  /** Every sensor that Decaid has found, whatever it measures. There are none in the same cases. */
  readonly sensors: readonly Sensor[];
  readonly grinder: Grinder;
  /** Stops listening, for good. */
  close(): void;
}

/** Decaid doesn't tell us when its gateway mode, sensors or grinder records change, so we ask this often. */
export const ASK_MODE_EVERY_MS = 30_000;

const NO_DEVICES: readonly Device[] = [];
const NONE: readonly never[] = [];

export function createStation(transport: Transport): Station {
  const [connection, setConnection] = createSignal<Connection>({ type: "connecting" }, { equals: isSame });
  const [known, setKnown] = createStore<{ devices: readonly Device[] }>({ devices: [] });
  const machine = createPlace((id: DeviceId) => createMachine(transport, id));
  const scale = createPlace((id: ScaleId) => createScale(transport, id));
  const connectedGrinder = createPlace((id: GrinderId) => createConnectedGrinder(transport, id));
  const grinderRecords = createGrinderRecords(transport);
  const sensors = createSensors(transport);
  const isReady = () => connection().type === "ready";

  // Solid applies a change a moment later, and until then a signal still has its old value. So what the code below
  // decides by is in variables of its own.
  let isOpen = false;
  let lastQuestion = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Asks for the gateway mode, now and from then on. */
  async function askMode(): Promise<GatewayMode | undefined> {
    clearTimeout(timer);
    const question = ++lastQuestion;
    const mode = await askGatewayMode(transport);
    // Another question, or losing the connection, has made this answer old.
    if (question !== lastQuestion) return mode;
    if (mode === "tracking") {
      setConnection({ type: "ready" });
      void sensors.ask();
      void grinderRecords.ask();
    } else if (mode) setConnection({ type: "wrongMode", mode, switchToTracking });
    timer = setTimeout(() => void askMode(), mode ? ASK_MODE_EVERY_MS : ASK_AGAIN_MS);
    return mode;
  }

  async function switchToTracking(): Promise<CommandResult> {
    const answer = await transport.request("POST /api/v1/settings", { body: { gatewayMode: "tracking" } });
    const problem = whyNot(answer);
    if (problem) return problem;
    if (!isOpen) return { type: "unconfirmed" };
    return { type: (await askMode()) === "tracking" ? "done" : "unconfirmed" };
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
    grinderRecords.forget();
  }

  const grinder: Grinder = {
    get connected() {
      return isReady() ? connectedGrinder.device : undefined;
    },
    get records() {
      return isReady() ? grinderRecords.all : NONE;
    },
  };

  const channel = transport.subscribe("ws/v1/devices", {
    onOpen() {
      isOpen = true;
      void askMode();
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
    if (isOpen && document.visibilityState === "visible") void askMode();
  };
  document.addEventListener("visibilitychange", onVisible);

  return {
    get connection() {
      return connection();
    },
    get devices() {
      return isReady() ? known.devices : NO_DEVICES;
    },
    get machine() {
      return isReady() ? machine.device : undefined;
    },
    get scale() {
      return isReady() ? scale.device : undefined;
    },
    get sensors() {
      return isReady() ? sensors.all : NONE;
    },
    grinder,
    close() {
      document.removeEventListener("visibilitychange", onVisible);
      channel.close();
      stopAsking();
      machine.put(undefined);
      scale.put(undefined);
      connectedGrinder.put(undefined);
      forgetLists();
    },
  };
}

/** Where there can be one device at a time. Another one, or the same one after it was gone, is made anew. */
function createPlace<Id extends DeviceId, D extends { readonly id: Id; close(): void }>(create: (id: Id) => D) {
  const [device, setDevice] = createSignal<D>();
  // The same as `device`, but up to date at once.
  let current: D | undefined;
  return {
    get device() {
      return device();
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
