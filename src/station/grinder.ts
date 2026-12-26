import { createSignal } from "solid-js";
import type { Grinder as DecaidGrinder } from "../../.decaid/rest.ts";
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

/** What Ritual itself knows about a grinder. It's kept whole in the record, and it's what counts. */
export interface RitualGrinder {
  /** Such as "Niche". `undefined` when nobody has said, and then it may be part of the model. */
  readonly brand: string | undefined;
  /** Such as "Zero". */
  readonly model: string;
}

/** The part of Decaid's own record that's made from ours. Other skins show that. */
type DecaidFields = Pick<DecaidGrinder, "model">;

export interface GrinderRecord extends RitualGrinder {
  readonly id: GrinderRecordId;
  /**
   * What Decaid has, where that's no longer what Ritual saved. So another skin or program changed it, and only a person can
   * say which is right. `undefined` when they agree.
   */
  readonly changedElsewhere: Partial<DecaidFields> | undefined;
}

/** What Decaid's own fields should be for this grinder. */
export function toDecaid({ brand, model }: RitualGrinder): DecaidFields {
  return { model: brand ? `${brand} ${model}` : model };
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
  const ours = ritualIn(extras);
  // One that Ritual didn't make has only what Decaid knows.
  const grinder = ours ?? { brand: undefined, model };
  const changedElsewhere = toDecaid(grinder).model === model ? undefined : { model };
  return { id: id as GrinderRecordId, ...grinder, changedElsewhere };
}

/**
 * Our grinder, which is `ritual` in the record's `extras`. That's a map where a skin can keep what it wants. The version is
 * for a later Ritual that keeps it in another way: one that we don't know doesn't count.
 */
function ritualIn(extras: unknown): RitualGrinder | undefined {
  const { ritual } = (extras ?? {}) as { ritual?: Partial<Record<string, unknown>> | null };
  if (ritual?.version !== 1 || typeof ritual.model !== "string") return undefined;
  return { brand: typeof ritual.brand === "string" ? ritual.brand : undefined, model: ritual.model };
}

/** So that asking again doesn't redraw anything when nothing changed. */
const isSame = (a: readonly GrinderRecord[], b: readonly GrinderRecord[]): boolean =>
  a.length === b.length &&
  a.every(({ id, brand, model, changedElsewhere }, index) => {
    const other = b[index];
    return (
      id === other?.id &&
      brand === other.brand &&
      model === other.model &&
      changedElsewhere?.model === other.changedElsewhere?.model
    );
  });
