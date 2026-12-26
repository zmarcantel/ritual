import { createSignal } from "solid-js";
import type { GrinderSnapshotState } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import type { GrinderId } from "./devices.ts";
import { isOneOf } from "./one-of.ts";
import { createQuestion } from "./question.ts";

/** Grinding, whichever way: with a grinder that's connected, or with one that Decaid only has notes about. */
export interface Grinder {
  /** Only one can be connected at a time. */
  readonly connected: ConnectedGrinder | undefined;
  /** Decaid's notes about grinders, without those that were archived. They're for any grinder, connected or not. */
  readonly records: readonly GrinderRecord[];
}

// How a grinder is set isn't here yet: the plan has that as a decision, R0002C.

export interface ConnectedGrinder {
  readonly id: GrinderId;
  /** `undefined` until it has said. */
  readonly state: GrinderSnapshotState | undefined;
}

declare const isGrinderRecordId: unique symbol;
/** Which record it is. That's not the id of a device. */
export type GrinderRecordId = string & { readonly [isGrinderRecordId]: true };

export interface GrinderRecord {
  readonly id: GrinderRecordId;
  /** Such as "Niche". `undefined` when we can't tell, and then it may be part of the model. */
  readonly brand: string | undefined;
  /** Such as "Zero". */
  readonly model: string;
}

// With a Record, it doesn't compile when Decaid gets a new one and it's missing here.
const STATES: Readonly<Record<GrinderSnapshotState, true>> = { idle: true, grinding: true, error: true, unknown: true };

export function createConnectedGrinder(transport: Transport, id: GrinderId): ConnectedGrinder & { close(): void } {
  const [state, setState] = createSignal<GrinderSnapshotState>();
  const channel = transport.subscribe("ws/v1/grinder/snapshot", {
    onMessage(message) {
      setState(isOneOf(STATES, message.state) ? message.state : "unknown");
    },
  });
  return {
    id,
    get state() {
      return state();
    },
    close: () => channel.close(),
  };
}

/** The records, kept up to date by asking for them: Decaid doesn't announce when they change. */
export function createGrinderRecords(transport: Transport) {
  const [records, setRecords] = createSignal<readonly GrinderRecord[]>([], { equals: isSame });
  const question = createQuestion(() => askRecords(transport), setRecords);
  return {
    get all(): readonly GrinderRecord[] {
      return records();
    },
    ask: () => question.ask(),
    /** Until they're asked for again, there are none. */
    forget(): void {
      question.giveUp();
      setRecords([]);
    },
  };
}

async function askRecords(transport: Transport): Promise<GrinderRecord[] | undefined> {
  const answer = await transport.request("GET /api/v1/grinders");
  const body: unknown = answer.type === "ok" ? answer.body : undefined;
  if (!Array.isArray(body)) return undefined;
  return body.flatMap((record: Partial<Record<string, unknown>>) => toRecord(record) ?? []);
}

function toRecord({ id, model, extras }: Partial<Record<string, unknown>>): GrinderRecord | undefined {
  if (typeof id !== "string" || typeof model !== "string") return undefined;
  return { id: id as GrinderRecordId, ...splitModel(model, brandIn(extras)) };
}

/**
 * Decaid only has a model, such as "Niche Zero". Other skins show that, so it stays whole, and Ritual's part of `extras`
 * says how much of it is the brand. If someone has since changed the model to another brand's, that no longer counts.
 */
function splitModel(whole: string, brand: string | undefined): Pick<GrinderRecord, "brand" | "model"> {
  const model = brand && whole.startsWith(`${brand} `) ? whole.slice(brand.length).trim() : "";
  return model ? { brand, model } : { brand: undefined, model: whole };
}

/** `extras` is for whatever a skin wants to keep. Ritual's part is `ritual`. */
function brandIn(extras: unknown): string | undefined {
  const { ritual } = (extras ?? {}) as { ritual?: { brand?: unknown } | null };
  return typeof ritual?.brand === "string" ? ritual.brand : undefined;
}

/** So that asking again doesn't redraw anything when nothing changed. */
const isSame = (a: readonly GrinderRecord[], b: readonly GrinderRecord[]): boolean =>
  a.length === b.length &&
  a.every(({ id, brand, model }, index) => {
    const other = b[index];
    return id === other?.id && brand === other.brand && model === other.model;
  });
