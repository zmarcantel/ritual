import { createSignal, untrack } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import { toAdded, type Added } from "./added.ts";
import { readLook, type BagLook } from "./bag-look.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { doesDye2Count } from "./dye2.ts";
import type { ShotId } from "./history.ts";
import { numberOf } from "./number-of.ts";
import { createQuestion } from "./question.ts";
import { textOf } from "./text-of.ts";

declare const isCoffeeId: unique symbol;
export type CoffeeId = string & { readonly [isCoffeeId]: true };
declare const isBagId: unique symbol;
export type BagId = string & { readonly [isBagId]: true };

/** A bag that isn't finished. Decaid calls it a batch. */
export interface Bag {
  readonly id: BagId;
  /** In grams, when it was new, and now. `undefined` if nobody has said. */
  readonly size: number | undefined;
  readonly left: number | undefined;
  /** At noon of that day, in ms. */
  readonly roastedAt: number | undefined;
  /** In somebody's own words, such as "medium-light". */
  readonly roastLevel: string | undefined;
}

/** A coffee that somebody has or had. Decaid calls it a bean, and other skins see the same ones. */
export interface Coffee {
  readonly id: CoffeeId;
  readonly roaster: string;
  readonly name: string;
  readonly country: string | undefined;
  readonly region: string | undefined;
  readonly processing: string | undefined;
  /** A blend has several. */
  readonly variety: readonly string[];
  /** Whatever somebody wrote, which is often what the roaster says that it tastes of. */
  readonly notes: string | undefined;
  /** The oldest first. */
  readonly bags: readonly Bag[];
  /** The last bag that was finished. It still says how this coffee is roasted. */
  readonly finished: Bag | undefined;
  /** What its bag looks like, if an AI has described it. */
  readonly look: BagLook | undefined;
}

export type CoffeeNames = Pick<Coffee, "roaster" | "name">;
/** What isn't in it stays, and `null` is for nothing any more. */
export interface CoffeeChange extends Partial<CoffeeNames> {
  readonly country?: string | null;
  readonly region?: string | null;
  readonly processing?: string | null;
  readonly variety?: readonly string[] | null;
  readonly notes?: string | null;
}
/** One that isn't there yet, with whatever is known about its beans. */
export type NewCoffee = CoffeeNames & {
  readonly [Key in Exclude<keyof CoffeeChange, keyof CoffeeNames>]?: NonNullable<CoffeeChange[Key]>;
};
/** `null` is for nothing any more. */
export interface BagChange {
  readonly size?: number | null;
  readonly left?: number | null;
  readonly roastedAt?: number | null;
  readonly roastLevel?: string | null;
  readonly isFinished?: boolean;
}

export interface Coffees {
  /** Without those that were removed, in the order that they were added. `undefined` until Decaid has answered. */
  readonly all: readonly Coffee[] | undefined;
  /** Those that were removed. Their shots are still counted, and still need a name. */
  readonly removed: readonly Coffee[];
  /** Asks Decaid again. It doesn't announce when they change. */
  ask(): Promise<void>;
  add(coffee: NewCoffee): Promise<Added<CoffeeId>>;
  change(id: CoffeeId, change: CoffeeChange): Promise<CommandResult>;
  /** `undefined` takes the picture away. */
  changeLook(id: CoffeeId, look: BagLook | undefined): Promise<CommandResult>;
  /** Also of the coffees that were removed: one that comes back would still have its picture. It stops at the first problem. */
  removeLooks(): Promise<CommandResult>;
  /** It's only put away, so that its shots can still be found. `restore` brings it back. */
  remove(id: CoffeeId): Promise<CommandResult>;
  restore(id: CoffeeId): Promise<CommandResult>;
  addBag(coffee: CoffeeId, bag: BagChange): Promise<Added<BagId>>;
  changeBag(id: BagId, change: BagChange): Promise<CommandResult>;
  /**
   * Takes what a shot used out of a bag, but only once for each shot: every tablet that's open wants to. If DYE2 does it,
   * Ritual doesn't.
   */
  takeFrom(id: BagId, grams: number, shotId: ShotId): Promise<CommandResult>;
}

type Raw = Partial<Record<string, unknown>>;

export function createCoffees(transport: Transport): Coffees & { forget(): void } {
  const [known, setKnown] = createSignal<KnownCoffees | undefined>(undefined, {
    // So that asking again doesn't redraw anything when nothing changed.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const question = createQuestion(() => askCoffees(transport), setKnown);
  /** What changed is only on screen once Decaid says so. */
  async function thenAsk<T>(command: Promise<T>): Promise<T> {
    const result = await command;
    await question.ask();
    return result;
  }
  const put = async (id: CoffeeId, body: Raw) =>
    whyNot(await transport.request("PUT /api/v1/beans/{id}", { params: { id }, body })) ?? { type: "done" as const };
  const putBag = async (id: BagId, body: Raw) =>
    whyNot(await transport.request("PUT /api/v1/bean-batches/{id}", { params: { id }, body })) ?? {
      type: "done" as const,
    };
  async function putLook(id: CoffeeId, look: BagLook | undefined): Promise<CommandResult> {
    const answer = await transport.request("GET /api/v1/beans/{id}", { params: { id } });
    const problem = whyNot(answer);
    if (problem) return problem;
    const { extras } = (answer.type === "ok" ? (answer.body ?? {}) : {}) as Raw;
    const others = isRaw(extras) ? extras : {};
    // It replaces all of `extras`, and some of that can be another skin's. JSON leaves out what's `undefined`.
    return put(id, { extras: { ...others, ritual: { ...oursIn(extras), version: 1, look } } });
  }

  return {
    get all() {
      return known()?.here;
    },
    get removed() {
      return known()?.removed ?? [];
    },
    ask: () => question.ask(),
    forget: () => question.giveUp(),
    add({ variety, ...coffee }) {
      const body = { ...coffee, ...(variety && { variety: [...variety] }) };
      return thenAsk(transport.request("POST /api/v1/beans", { body }).then((answer) => toAdded<CoffeeId>(answer)));
    },
    change: (id, change) => thenAsk(put(id, { ...change })),
    changeLook: (id, look) => thenAsk(putLook(id, look)),
    removeLooks: () =>
      thenAsk(
        (async () => {
          const { here = [], removed = [] } = untrack(known) ?? {};
          for (const { id, look } of [...here, ...removed]) {
            const result: CommandResult = look ? await putLook(id, undefined) : { type: "done" };
            if (result.type !== "done") return result;
          }
          return { type: "done" };
        })(),
      ),
    remove: (id) => thenAsk(put(id, { archived: true })),
    restore: (id) => thenAsk(put(id, { archived: false })),
    addBag(beanId, { size, roastedAt, roastLevel }) {
      const body = {
        ...(size ? { weight: size } : {}),
        ...(roastedAt ? { roastDate: toDate(roastedAt) } : {}),
        ...(roastLevel ? { roastLevel } : {}),
      };
      const answer = transport.request("POST /api/v1/beans/{beanId}/batches", { params: { beanId }, body });
      return thenAsk(answer.then((now) => toAdded<BagId>(now)));
    },
    changeBag(id, { size, left, roastedAt, roastLevel, isFinished }) {
      const body: Raw = {};
      if (size !== undefined) body.weight = size;
      if (left !== undefined) body.weightRemaining = left;
      if (roastedAt !== undefined) body.roastDate = roastedAt === null ? null : toDate(roastedAt);
      if (roastLevel !== undefined) body.roastLevel = roastLevel;
      if (isFinished !== undefined) body.archived = isFinished;
      return thenAsk(putBag(id, body));
    },
    async takeFrom(id, grams, shotId) {
      const isTaken = await doesDye2Count(transport);
      // Without knowing, one dose too few is better than one too many: that would grow with every shot.
      if (isTaken === undefined) return { type: "unconfirmed" };
      if (isTaken) return { type: "done" };
      const answer = await transport.request("GET /api/v1/bean-batches/{id}", { params: { id } });
      const problem = whyNot(answer);
      if (problem) return problem;
      const { weightRemaining, extras } = (answer.type === "ok" ? (answer.body ?? {}) : {}) as Raw;
      const left = numberOf(weightRemaining);
      const others = isRaw(extras) ? extras : {};
      const ours = oursIn(extras);
      if (left === undefined || ours.lastShot === shotId) return { type: "done" };
      // It replaces all of `extras`, and some of that can be another skin's.
      const ritual = { ...ours, version: 1, lastShot: shotId };
      // Dialing in by hand ends with numbers such as 143.99999999999997.
      const weight = Math.max(0, Math.round((left - grams) * 10) / 10);
      return thenAsk(putBag(id, { weightRemaining: weight, extras: { ...others, ritual } }));
    },
  };
}

const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

/** What Ritual keeps with one of Decaid's records. */
const oursIn = (extras: unknown): Raw => (isRaw(extras) && isRaw(extras.ritual) ? extras.ritual : {});

interface KnownCoffees {
  readonly here: readonly Coffee[];
  readonly removed: readonly Coffee[];
}

async function askCoffees(transport: Transport): Promise<KnownCoffees | undefined> {
  const [beans, batches] = await Promise.all([
    transport.request("GET /api/v1/beans", { query: { includeArchived: true } }),
    transport.request("GET /api/v1/bean-batches", { query: { includeArchived: true } }),
  ]);
  const coffees = listIn(beans)?.sort(byAge);
  const bags = listIn(batches)?.sort(byAge);
  if (!coffees || !bags) return undefined;
  const those = (isRemoved: boolean) =>
    coffees.filter(({ archived }) => (archived === true) === isRemoved).flatMap((each) => toCoffee(each, bags) ?? []);
  return { here: those(false), removed: those(true) };
}
function listIn(answer: { readonly type: string; readonly body?: unknown }): Raw[] | undefined {
  return answer.type === "ok" && Array.isArray(answer.body) ? answer.body.filter(isRaw) : undefined;
}
const byAge = (a: Raw, b: Raw) => String(a.createdAt).localeCompare(String(b.createdAt));

function toCoffee(raw: Raw, bags: readonly Raw[]): Coffee | undefined {
  const { id, roaster, name, country, region, processing, variety, notes, extras } = raw;
  if (typeof id !== "string" || typeof name !== "string") return undefined;
  const its = (isFinished: boolean) =>
    bags
      .filter(({ beanId, archived }) => beanId === id && (archived === true) === isFinished)
      .flatMap((bag) => toBag(bag) ?? []);
  return {
    id: id as CoffeeId,
    roaster: textOf(roaster) ?? "",
    name,
    country: textOf(country),
    region: textOf(region),
    processing: textOf(processing),
    variety: Array.isArray(variety) ? variety.flatMap((each) => textOf(each) ?? []) : [],
    notes: textOf(notes),
    bags: its(false),
    finished: its(true).pop(),
    look: readLook(oursIn(extras).look),
  };
}

function toBag({ id, weight, weightRemaining, roastDate, roastLevel }: Raw): Bag | undefined {
  if (typeof id !== "string") return undefined;
  return {
    id: id as BagId,
    size: numberOf(weight),
    left: numberOf(weightRemaining),
    roastedAt: typeof roastDate === "string" ? dayOf(roastDate) : undefined,
    roastLevel: textOf(roastLevel),
  };
}

/**
 * It's a day, but Decaid has a time. Ritual sends noon, so that no time zone makes it another day. Others send midnight in
 * UTC, which in America is still the day before.
 */
function dayOf(date: string): number | undefined {
  const isMidnightInUtc = /T00:00:00(\.0+)?Z$/.test(date);
  const at = isMidnightInUtc ? new Date(date.slice(0, 10) + "T12:00:00") : new Date(date);
  const noon = at.setHours(12, 0, 0, 0);
  return Number.isNaN(noon) ? undefined : noon;
}
const toDate = (at: number) => new Date(at).toISOString();
