import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { Coffee, CoffeeNames } from "./coffees.ts";
import { isCupOff } from "./cup.ts";
import { toState } from "./machine-state.ts";
import { numberOf } from "./number-of.ts";
import { coffeeIn, isRaw, toEarlier, type EarlierShot, type ShotId } from "./saved-shot.ts";
import type { ShotSample } from "./shots.ts";
import { textOf } from "./text-of.ts";

export interface CoffeeAsked extends Pick<Coffee, "id" | "name" | "roaster"> {
  /** What it was called before. */
  readonly older: readonly CoffeeNames[];
}
/** Decaid finds a coffee's shots by their bag, and those without one only by the names that they were made with. */
export const queriesFor = ({ id, name, roaster, older }: CoffeeAsked): readonly Readonly<Record<string, string>>[] => [
  { beanId: id },
  ...[{ name, roaster }, ...older].map((names) => ({
    coffeeName: names.name,
    ...(names.roaster && { coffeeRoaster: names.roaster }),
  })),
];

export interface EarlierList {
  /** The latest first. */
  readonly shots: readonly EarlierShot[];
  /** Whether Decaid has older ones. */
  readonly hasMore: boolean;
}
/** How a shot went, while the water ran. */
export interface ShotCourse {
  readonly id: ShotId;
  readonly samples: readonly ShotSample[];
}

/** Every shot that Decaid saved, a few at a time, because there can be thousands. */
export interface Earlier {
  /** `undefined` until Decaid has answered. */
  readonly list: EarlierList | undefined;
  /** Of the shot that was asked about last. */
  readonly course: ShotCourse | undefined;
  /** Begins again with the latest. Without a coffee, it's all of them. */
  ask(coffee?: CoffeeAsked): Promise<void>;
  /** Adds older ones. */
  askMore(): Promise<void>;
  askCourse(id: ShotId): Promise<void>;
}

/** How many at a time. Each has its whole profile with it, which is a few KB. */
export const EARLIER_AT_ONCE = 30;

/** One question to Decaid, and how far it was answered. */
interface Source {
  readonly query: Readonly<Record<string, string>>;
  offset: number;
  isDone: boolean;
  /** When the oldest that it gave so far was made. */
  oldest: number;
}
interface Asked {
  readonly coffee: CoffeeAsked | undefined;
  readonly sources: readonly Source[];
  readonly found: Map<ShotId, EarlierShot>;
}

export function createEarlier(transport: Transport) {
  const [list, setList] = createSignal<EarlierList>();
  const [course, setCourse] = createSignal<ShotCourse>();
  let asked: Asked | undefined;
  /** The same as `list`, but up to date at once. */
  let shown: readonly EarlierShot[] = [];
  let isAsking = false;
  let courseAsked: ShotId | undefined;

  async function load(now: Asked): Promise<void> {
    isAsking = true;
    const answers = await Promise.all(
      now.sources.map(async (source) => ({ source, items: source.isDone ? [] : await askFor(source) })),
    );
    // Somebody has asked for something else meanwhile.
    if (asked !== now) return;
    isAsking = false;
    // All of them or none, so that it can simply be asked again.
    if (answers.some(({ items }) => items === undefined)) return;
    for (const { source, items = [] } of answers) {
      if (source.isDone) continue;
      source.offset += items.length;
      source.isDone = items.length < EARLIER_AT_ONCE;
      for (const raw of items) {
        const shot = isRaw(raw) ? toEarlier(raw) : undefined;
        if (!shot) continue;
        source.oldest = Math.min(source.oldest, shot.madeAt);
        const noted = isRaw(raw) ? coffeeIn(raw) : undefined;
        // As in `askShots`: a new coffee can have the name of an old one.
        const isIts = !now.coffee || !noted || (noted.id === now.coffee.id) === noted.isRight;
        if (isIts) now.found.set(shot.id, shot);
      }
    }
    // Two sources don't reach equally far back. What's older than where one of them has got to could still have some in between.
    const from = Math.max(...now.sources.map(({ isDone, oldest }) => (isDone ? -Infinity : oldest)));
    shown = [...now.found.values()].filter(({ madeAt }) => madeAt >= from).sort((a, b) => b.madeAt - a.madeAt);
    setList({ shots: shown, hasMore: now.sources.some(({ isDone }) => !isDone) });
  }
  async function askFor({ query, offset }: Source): Promise<readonly unknown[] | undefined> {
    const answer = await transport.request("GET /api/v1/shots", {
      query: { ...query, limit: EARLIER_AT_ONCE, offset },
    });
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    return isRaw(body) && Array.isArray(body.items) ? body.items : undefined;
  }

  return {
    get list() {
      return list();
    },
    get course() {
      return course();
    },
    /** For what decides by it in the same moment. */
    known: () => shown,
    ask(coffee?: CoffeeAsked): Promise<void> {
      const queries: readonly Source["query"][] = coffee ? queriesFor(coffee) : [{}];
      const sources = queries.map((query) => ({ query, offset: 0, isDone: false, oldest: Infinity }));
      // What's there now stays until the answer comes, unless it's about something else.
      if (asked && asked.coffee?.id !== coffee?.id) setList(undefined);
      asked = { coffee, sources, found: new Map() };
      return load(asked);
    },
    async askMore(): Promise<void> {
      if (asked && !isAsking) await load(asked);
    },
    async askCourse(id: ShotId): Promise<void> {
      courseAsked = id;
      const answer = await transport.request("GET /api/v1/shots/{id}", { params: { id } });
      if (courseAsked === id && answer.type === "ok") setCourse({ id, samples: samplesIn(answer.body) });
    },
    /** An answer that's on its way may be from before. */
    forget(): void {
      asked = undefined;
      isAsking = false;
      courseAsked = undefined;
    },
  };
}

/** From the first water to the last, as `createShots` collects them while a shot runs. */
function samplesIn(shot: unknown): readonly ShotSample[] {
  if (!isRaw(shot) || !Array.isArray(shot.measurements)) return [];
  let begin: number | undefined;
  return shot.measurements.flatMap((each: unknown): readonly ShotSample[] => {
    const machine = isRaw(each) && isRaw(each.machine) ? each.machine : {};
    const { state, substate } = isRaw(machine.state) ? machine.state : {};
    const its = toState({ state: textOf(state), substate: textOf(substate) } as Parameters<typeof toState>[0]);
    if (its?.type !== "espresso" || (its.phase !== "preinfusion" && its.phase !== "pouring")) return [];
    const at = Date.parse(textOf(machine.timestamp) ?? "");
    const [pressure, flow] = [numberOf(machine.pressure), numberOf(machine.flow)];
    if (Number.isNaN(at) || pressure === undefined || flow === undefined) return [];
    begin ??= at;
    const weight = numberOf(isRaw(each) && isRaw(each.scale) ? each.scale.weight : undefined);
    const isOff = weight === undefined || isCupOff(weight);
    return [{ seconds: (at - begin) / 1_000, pressure, flow, weight: isOff ? undefined : weight }];
  });
}
