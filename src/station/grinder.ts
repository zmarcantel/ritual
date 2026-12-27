import { createSignal } from "solid-js";
import type { GrinderSnapshotState } from "../../.decaid/websocket-schemas.ts";
import type { Transport } from "../decaid/transport.ts";
import { toAdded, type Added } from "./added.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { GrinderId } from "./devices.ts";
import { numberOf } from "./number-of.ts";
import { isOneOf } from "./one-of.ts";
import { createQuestion } from "./question.ts";
import { textOf } from "./text-of.ts";

/** Grinding, whichever way: with a grinder that's connected, or with one that Decaid only has notes about. */
export interface Grinder {
  /** Only one can be connected at a time. */
  readonly connected: ConnectedGrinder | undefined;
  /** Decaid's notes about grinders, without those that were archived. They're for any grinder, connected or not. */
  readonly records: readonly GrinderRecord[];
  add(grinder: RitualGrinder): Promise<Added<GrinderRecordId>>;
  /** Saves Ritual's grinder and Decaid's own fields together, so they agree again. */
  change(id: GrinderRecordId, grinder: RitualGrinder): Promise<CommandResult>;
  /** It's only put away. `restore` brings it back. */
  remove(id: GrinderRecordId): Promise<CommandResult>;
  restore(id: GrinderRecordId): Promise<CommandResult>;
}

export interface ConnectedGrinder {
  readonly id: GrinderId;
  /** `undefined` until it has said. */
  readonly state: GrinderSnapshotState | undefined;
}

declare const isGrinderRecordId: unique symbol;
/** Which record it is. That's not the id of a device. */
export type GrinderRecordId = string & { readonly [isGrinderRecordId]: true };

declare const isBurrsId: unique symbol;
export type BurrsId = string & { readonly [isBurrsId]: true };
export const BURR_SHAPES = ["conical", "flat"] as const;
export type BurrShape = (typeof BURR_SHAPES)[number];

/** A set of burrs. A grind only means something for the burrs that it was used with. */
export interface Burrs {
  readonly id: BurrsId;
  /** Such as "SSP High Uniformity". */
  readonly name: string | undefined;
  /** In mm. */
  readonly size: number | undefined;
  readonly shape: BurrShape | undefined;
}

/** What Ritual itself knows about a grinder. It's kept whole in the record, and it's what counts. */
export interface RitualGrinder {
  /** What its owner calls it, such as "Dark Roasts". It helps when there are several at one machine. */
  readonly nickname: string | undefined;
  /** Such as "Niche". `undefined` when nobody has said, and then it may be part of the model. */
  readonly brand: string | undefined;
  /** Such as "Zero". */
  readonly model: string;
  readonly burrs: readonly [Burrs, ...Burrs[]];
  /** Which of them is in the grinder. */
  readonly burrsIn: BurrsId;
  /** How much one step on its dial is. */
  readonly step: number;
  /** Only a note. */
  readonly catchCup: string | undefined;
}
/** For one that nobody has said it of. Most dials have tenths, or can be read as if they do. */
export const USUAL_STEP = 0.1;

/** The part of Decaid's own record that's made from ours. Other skins show that. `null` is for nothing. */
export interface DecaidFields {
  readonly model: string;
  readonly burrs: string | null;
  readonly burrSize: number | null;
  readonly burrType: string | null;
  readonly settingSmallStep: number | null;
}

export interface GrinderRecord extends RitualGrinder {
  readonly id: GrinderRecordId;
  /**
   * What Decaid has, where that's no longer what Ritual saved. So another skin or program changed it, and only a person can
   * say which is right. `undefined` when they agree.
   */
  readonly changedElsewhere: Partial<DecaidFields> | undefined;
}

/** The set that's in it. */
export const burrsOf = ({ burrs, burrsIn }: RitualGrinder): Burrs => burrs.find(({ id }) => id === burrsIn) ?? burrs[0];
/** "Niche Zero". */
export const makeOf = ({ brand, model }: Pick<RitualGrinder, "brand" | "model">): string =>
  brand ? `${brand} ${model}` : model;

/** "SSP, 64mm flat". Empty if nobody has said anything. */
export function burrsText({ name, size, shape }: Burrs): string {
  const kind = [size === undefined ? undefined : `${size}mm`, shape].filter((part) => part !== undefined).join(" ");
  return [name, kind].filter(Boolean).join(", ");
}

/** What Decaid's own fields should be for this grinder. */
export function toDecaid(grinder: RitualGrinder): DecaidFields {
  const { name, size, shape } = burrsOf(grinder);
  return {
    model: makeOf(grinder),
    burrs: name ?? null,
    burrSize: size ?? null,
    burrType: shape ?? null,
    settingSmallStep: grinder.step,
  };
}

/** Our grinder, with some of what Decaid has instead. */
export function withDecaid(grinder: RitualGrinder, fields: Partial<DecaidFields>): RitualGrinder {
  const { model, burrs, burrSize, burrType, settingSmallStep } = fields;
  const { brand } = grinder;
  const itsOwn = burrsOf(grinder);
  const changed: Burrs = {
    id: itsOwn.id,
    name: burrs === undefined ? itsOwn.name : (burrs ?? undefined),
    size: burrSize === undefined ? itsOwn.size : (burrSize ?? undefined),
    shape: burrType === undefined ? itsOwn.shape : shapeOf(burrType),
  };
  const [first, ...others] = grinder.burrs;
  const put = (each: Burrs) => (each.id === changed.id ? changed : each);
  return {
    ...grinder,
    ...(model === undefined
      ? {}
      : brand && model.startsWith(`${brand} `)
        ? { model: model.slice(brand.length + 1) }
        : // There's no telling which part of it is the brand.
          { brand: undefined, model }),
    burrs: [put(first), ...others.map(put)],
    step: settingSmallStep || grinder.step,
  };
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

type Raw = Partial<Record<string, unknown>>;

/** The records, kept up to date by asking for them: Decaid doesn't announce when they change. */
export function createGrinderRecords(transport: Transport) {
  const [records, setRecords] = createSignal<readonly GrinderRecord[]>([], {
    // So that asking again doesn't redraw anything when nothing changed.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const question = createQuestion(() => askRecords(transport), setRecords);
  /** What changed is only on screen once Decaid says so. */
  async function thenAsk<T>(command: Promise<T>): Promise<T> {
    const result = await command;
    await question.ask();
    return result;
  }
  const put = async (id: GrinderRecordId, body: Raw): Promise<CommandResult> =>
    whyNot(await transport.request("PUT /api/v1/grinders/{id}", { params: { id }, body })) ?? { type: "done" };
  const bodyFor = (grinder: RitualGrinder, others: Raw) => ({
    ...toDecaid(grinder),
    extras: { ...others, ritual: { version: 1, ...wholeOf(grinder) } },
  });

  async function change(id: GrinderRecordId, grinder: RitualGrinder): Promise<CommandResult> {
    const answer = await transport.request("GET /api/v1/grinders/{id}", { params: { id } });
    const problem = whyNot(answer);
    if (problem) return problem;
    const { extras } = (answer.type === "ok" ? (answer.body ?? {}) : {}) as Raw;
    // It replaces all of `extras`, and some of that can be another skin's.
    return put(id, bodyFor(grinder, isRaw(extras) ? extras : {}));
  }

  return {
    get all(): readonly GrinderRecord[] {
      return records();
    },
    ask: () => question.ask(),
    add: (grinder: RitualGrinder): Promise<Added<GrinderRecordId>> =>
      thenAsk(
        transport
          .request("POST /api/v1/grinders", { body: withoutNulls(bodyFor(grinder, {})) })
          .then((answer) => toAdded<GrinderRecordId>(answer)),
      ),
    change: (id: GrinderRecordId, grinder: RitualGrinder) => thenAsk(change(id, grinder)),
    remove: (id: GrinderRecordId) => thenAsk(put(id, { archived: true })),
    restore: (id: GrinderRecordId) => thenAsk(put(id, { archived: false })),
    /** Until they're asked for again, there are none. */
    forget(): void {
      question.giveUp();
      setRecords([]);
    },
  };
}

const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const withoutNulls = <T extends object>(body: T) =>
  Object.fromEntries(Object.entries(body).filter(([, value]) => value !== null)) as {
    [Name in keyof T]: NonNullable<T[Name]>;
  };

/** Only what's ours: a record has more, and all of it would be saved. */
const wholeOf = ({ nickname, brand, model, burrs, burrsIn, step, catchCup }: RitualGrinder): RitualGrinder => ({
  nickname,
  brand,
  model,
  burrs,
  burrsIn,
  step,
  catchCup,
});

async function askRecords(transport: Transport): Promise<GrinderRecord[] | undefined> {
  const answer = await transport.request("GET /api/v1/grinders");
  const body: unknown = answer.type === "ok" ? answer.body : undefined;
  if (!Array.isArray(body)) return undefined;
  const byAge = (a: Raw, b: Raw) => String(a.createdAt).localeCompare(String(b.createdAt));
  return body
    .filter(isRaw)
    .sort(byAge)
    .flatMap((record) => toRecord(record) ?? []);
}

function toRecord(raw: Raw): GrinderRecord | undefined {
  const { id, model, extras } = raw;
  if (typeof id !== "string" || typeof model !== "string") return undefined;
  const theirs: DecaidFields = {
    model,
    burrs: textOf(raw.burrs) ?? null,
    burrSize: numberOf(raw.burrSize) ?? null,
    burrType: textOf(raw.burrType) ?? null,
    settingSmallStep: numberOf(raw.settingSmallStep) ?? null,
  };
  // Until somebody says more, a grinder has one set of burrs, and that can have the grinder's own id.
  const burrsIn = id as string as BurrsId;
  const ours = ritualIn(extras, burrsIn);
  if (ours) return { id: id as GrinderRecordId, ...ours, changedElsewhere: differenceIn(toDecaid(ours), theirs) };
  // One that Ritual didn't make has only what Decaid knows.
  const plain: RitualGrinder = {
    nickname: undefined,
    brand: undefined,
    model,
    burrs: [{ id: burrsIn, name: undefined, size: undefined, shape: undefined }],
    burrsIn,
    step: USUAL_STEP,
    catchCup: undefined,
  };
  return { id: id as GrinderRecordId, ...withDecaid(plain, theirs), changedElsewhere: undefined };
}

function differenceIn(ours: DecaidFields, theirs: DecaidFields): Partial<DecaidFields> | undefined {
  const names = Object.keys(ours) as (keyof DecaidFields)[];
  const different = names.filter((name) => ours[name] !== theirs[name]);
  return different.length === 0 ? undefined : Object.fromEntries(different.map((name) => [name, theirs[name]]));
}

/**
 * Our grinder, which is `ritual` in the record's `extras`. That's a map where a skin can keep what it wants. The version is
 * for a later Ritual that keeps it in another way: one that we don't know doesn't count.
 */
function ritualIn(extras: unknown, itsOwn: BurrsId): RitualGrinder | undefined {
  const ritual = isRaw(extras) && isRaw(extras.ritual) ? extras.ritual : undefined;
  if (ritual?.version !== 1 || typeof ritual.model !== "string") return undefined;
  const [first = { id: itsOwn, name: undefined, size: undefined, shape: undefined }, ...others] = (
    Array.isArray(ritual.burrs) ? ritual.burrs.filter(isRaw) : []
  ).flatMap((each) => toBurrs(each) ?? []);
  const burrs = [first, ...others] as const;
  return {
    nickname: textOf(ritual.nickname),
    brand: textOf(ritual.brand),
    model: ritual.model,
    burrs,
    burrsIn: (burrs.find(({ id }) => id === ritual.burrsIn) ?? first).id,
    step: numberOf(ritual.step) || USUAL_STEP,
    catchCup: textOf(ritual.catchCup),
  };
}

const toBurrs = ({ id, name, size, shape }: Raw): Burrs | undefined =>
  typeof id === "string"
    ? { id: id as BurrsId, name: textOf(name), size: numberOf(size), shape: shapeOf(shape) }
    : undefined;
/** Others may write it their own way, such as "Conical". */
const shapeOf = (text: unknown): BurrShape | undefined =>
  BURR_SHAPES.find((shape) => typeof text === "string" && text.toLowerCase().includes(shape));
