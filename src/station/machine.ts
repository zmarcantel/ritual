import { createSignal } from "solid-js";
import type { MachineCapabilitiesCapabilitiesItem } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import type { DeviceId } from "./devices.ts";
import { isOneOf } from "./one-of.ts";

/** An extra that the machine itself has, rather than something that Decaid does for it. */
export type Capability = MachineCapabilitiesCapabilitiesItem;

/** The machine that Decaid is connected to. When it comes back after being gone, it's a new one. */
export interface Machine {
  readonly id: DeviceId;
  /** `undefined` until the machine has said. Most machines have none. */
  readonly capabilities: ReadonlySet<Capability> | undefined;
}

/** How long to wait before asking again when there's no answer, such as while the machine is still starting up. */
export const ASK_AGAIN_MS = 1_000;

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

export function createMachine(transport: Transport, id: DeviceId): Machine & { close(): void } {
  const [capabilities, setCapabilities] = createSignal<ReadonlySet<Capability>>();
  let isClosed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function askCapabilities(): Promise<void> {
    const answer = await transport.request("GET /api/v1/machine/capabilities");
    // It could be about the machine that came after this one.
    if (isClosed) return;
    const found: unknown = answer.type === "ok" ? answer.body?.capabilities : undefined;
    if (Array.isArray(found)) setCapabilities(new Set(found.filter((each) => isOneOf(CAPABILITIES, each))));
    else timer = setTimeout(() => void askCapabilities(), ASK_AGAIN_MS);
  }
  void askCapabilities();

  return {
    id,
    get capabilities() {
      return capabilities();
    },
    close() {
      isClosed = true;
      clearTimeout(timer);
    },
  };
}
