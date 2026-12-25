import { createSignal, createStore, reconcile } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { CommandResult } from "./command.ts";
import { devicesIn, type Device } from "./devices.ts";
import { askGatewayMode, type GatewayMode } from "./gateway-mode.ts";
import { ASK_AGAIN_MS, createMachine, type Machine } from "./machine.ts";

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
  /** Stops listening, for good. */
  close(): void;
}

/** Decaid doesn't tell us when its gateway mode changes, so we ask this often. */
export const ASK_MODE_EVERY_MS = 30_000;

const NO_DEVICES: readonly Device[] = [];

export function createStation(transport: Transport): Station {
  const [connection, setConnection] = createSignal<Connection>({ type: "connecting" }, { equals: isSame });
  const [known, setKnown] = createStore<{ devices: readonly Device[] }>({ devices: [] });
  const [machine, setMachine] = createSignal<ReturnType<typeof createMachine>>();
  const isReady = () => connection().type === "ready";

  // Solid applies a change a moment later, and until then a signal still has its old value. So what the code below
  // decides by is in variables of its own.
  let isOpen = false;
  let current: ReturnType<typeof createMachine> | undefined;
  let lastQuestion = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Asks for the gateway mode, now and from then on. */
  async function askMode(): Promise<GatewayMode | undefined> {
    clearTimeout(timer);
    const question = ++lastQuestion;
    const mode = await askGatewayMode(transport);
    // Another question, or losing the connection, has made this answer old.
    if (question !== lastQuestion) return mode;
    if (mode === "tracking") setConnection({ type: "ready" });
    else if (mode) setConnection({ type: "wrongMode", mode, switchToTracking });
    timer = setTimeout(() => void askMode(), mode ? ASK_MODE_EVERY_MS : ASK_AGAIN_MS);
    return mode;
  }

  async function switchToTracking(): Promise<CommandResult> {
    const answer = await transport.request("POST /api/v1/settings", { body: { gatewayMode: "tracking" } });
    if (answer.type === "refused") return { type: "refused", reason: answer.reason };
    if (answer.type === "unreachable") return { type: "unreachable" };
    if (!isOpen) return { type: "unconfirmed" };
    return { type: (await askMode()) === "tracking" ? "done" : "unconfirmed" };
  }

  function showDevices(devices: readonly Device[]): void {
    setKnown((draft) => {
      reconcile({ devices }, "id")(draft);
    });
    const connected = devices.find(({ type, state }) => type === "machine" && state === "connected");
    if (connected?.id === current?.id) return;
    current?.close();
    current = connected && createMachine(transport, connected.id);
    setMachine(current);
  }

  function stopAsking(): void {
    isOpen = false;
    lastQuestion++;
    clearTimeout(timer);
  }

  const channel = transport.subscribe("ws/v1/devices", {
    onOpen() {
      isOpen = true;
      void askMode();
    },
    onMessage(message) {
      const devices = devicesIn(message);
      if (devices) showDevices(devices);
    },
    onClose() {
      stopAsking();
      setConnection({ type: "lost" });
      // They may have changed by the time that it's back.
      showDevices(NO_DEVICES);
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
      return isReady() ? machine() : undefined;
    },
    close() {
      document.removeEventListener("visibilitychange", onVisible);
      channel.close();
      stopAsking();
      current?.close();
    },
  };
}

/** Whether nothing changed, so that asking for the mode again doesn't redraw anything. */
function isSame(a: Connection, b: Connection): boolean {
  return a.type === b.type && (a.type !== "wrongMode" || b.type !== "wrongMode" || a.mode === b.mode);
}
