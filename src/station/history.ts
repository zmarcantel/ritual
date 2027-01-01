import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { CoffeeId } from "./coffees.ts";
import { createEarlier, queriesFor, type CoffeeAsked, type Earlier } from "./earlier.ts";
import { createQuestion } from "./question.ts";
import {
  coffeeIn,
  isRaw,
  NOT_RATED,
  toBrewed,
  toCounted,
  toEarlier,
  toSaved,
  type BrewedCoffee,
  type CountedShot,
  type EarlierShot,
  type NotedDrink,
  type Rating,
  type Raw,
  type SavedShot,
  type ShotId,
} from "./saved-shot.ts";

export {
  NOT_RATED,
  TASTES,
  type BrewedCoffee,
  type CountedShot,
  type Rating,
  type SavedShot,
  type ShotId,
  type StarCount,
  type Taste,
} from "./saved-shot.ts";

/** What Ritual adds to a shot. What isn't in it stays as it is. */
export interface ShotNote extends Partial<Rating> {
  readonly seconds?: number;
  /** In the cup. Decaid has saved its own by then, and stops counting sooner. */
  readonly weight?: number;
  /** All of it each time, because Decaid would keep what's left out. */
  readonly drink?: NotedDrink;
}

export interface History {
  /** The coffee of every shot of the last `LATELY_MS`, the latest first. `undefined` until Decaid has answered. */
  readonly brewedLately: readonly BrewedCoffee[] | undefined;
  askBrewedLately(): Promise<void>;
  /** One more shot, so that nobody has to ask for a month of them again. */
  addBrewed(coffee: BrewedCoffee): void;
  /** Every shot there is, the oldest first. `undefined` until all of them are there. */
  readonly all: readonly CountedShot[] | undefined;
  /** The first time, it's a few hundred KB for each 100 shots, so only when they're shown. After that, it's only what's new. */
  askAll(): Promise<void>;
  /** The last shots of each coffee that was asked about, the latest first. */
  readonly of: Readonly<Record<CoffeeId, readonly SavedShot[]>>;
  /** What was said since Ritual was opened, also about shots that aren't in `of`. */
  readonly ratings: Readonly<Record<ShotId, Rating>>;
  /** Every drink, whatever its coffee. */
  readonly earlier: Earlier;
  /** Decaid doesn't announce new shots to skins. */
  ask(coffee: CoffeeAsked): Promise<void>;
  /** The last few of a coffee, with their profiles, the latest first. `undefined` if Decaid doesn't answer. */
  askLatest(coffee: CoffeeAsked): Promise<readonly EarlierShot[] | undefined>;
  /** It counts here at once, and is sent at once too, unless it's typed. It's over when Decaid has it. */
  note(id: ShotId, note: ShotNote): Promise<void>;
}

/** Only for what's typed: it comes letter by letter, and Decaid writes the whole shot again for each change. */
export const KEEP_NOTE_AFTER_MS = 500;
export const TRY_NOTE_AGAIN_MS = 3_000;
/** Decaid says no while it's still saving the shot. After this many times, it isn't there. */
const MOST_REFUSALS = 5;
/** More than anybody looks at, because some may have been stopped early. */
const HOW_MANY = 20;
/** Only the last counts, but it may not say enough. Each has its whole profile with it. */
const FEW = 5;

/**
 * What counts as lately. It's a time and not a number of shots, so that a big bag that's long finished doesn't count for more than what
 * somebody drinks now.
 */
export const LATELY_MS = 30 * 86_400_000;
/** The most that Decaid gives at once. */
const PAGE = 100;
/** For a café. What's brewed the most is clear by then, and each page is a few hundred KB. */
const MOST_PAGES = 5;

export function createHistory(transport: Transport): History & { forget(): void } {
  const [saved, setSaved] = createSignal<Readonly<Record<CoffeeId, readonly SavedShot[]>>>({});
  const [ratings, setRatings] = createSignal<Readonly<Record<ShotId, Rating>>>({});
  const [brewedLately, setBrewedLately] = createSignal<readonly BrewedCoffee[] | undefined>(undefined, {
    // So that asking again doesn't redraw anything when nothing changed.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const latelyQuestion = createQuestion(() => askLately(transport), setBrewedLately);
  const [all, setAll] = createSignal<readonly CountedShot[] | undefined>(undefined);
  let counted: ReadonlyMap<ShotId, CountedShot> = new Map();
  let counting: Promise<void> | undefined;
  async function count(): Promise<void> {
    const found = await askAll(transport, counted);
    if (!found) return;
    counted = found;
    setAll([...found.values()].sort((a, b) => a.madeAt - b.madeAt));
  }
  const questions = new Map<CoffeeId, number>();
  const writers = new Map<ShotId, ReturnType<typeof createWriter>>();
  /** The same as `saved`, but up to date at once. */
  let known: Readonly<Record<CoffeeId, readonly SavedShot[]>> = {};
  let said: Readonly<Record<ShotId, Rating>> = {};

  const earlier = createEarlier(transport);
  const ratingOf = (id: ShotId) =>
    said[id] ?? [...Object.values(known).flat(), ...earlier.known()].find((shot) => shot.id === id)?.rating;
  const withRatings = <Shot extends SavedShot>(shots: readonly Shot[]): readonly Shot[] => {
    const now = ratings();
    return shots.map((shot) => (now[shot.id] ? { ...shot, rating: now[shot.id]! } : shot));
  };

  return {
    get of() {
      return Object.fromEntries(Object.entries(saved()).map(([id, shots]) => [id, withRatings(shots)]));
    },
    get ratings() {
      return ratings();
    },
    get brewedLately() {
      return brewedLately();
    },
    earlier: {
      get list() {
        const { list } = earlier;
        return list && { ...list, shots: withRatings(list.shots) };
      },
      get course() {
        return earlier.course;
      },
      ask: (coffee) => earlier.ask(coffee),
      askMore: () => earlier.askMore(),
      askCourse: (id) => earlier.askCourse(id),
    },
    askBrewedLately: () => latelyQuestion.ask(),
    addBrewed({ id, name, roaster }) {
      // Until Decaid has answered, its answer will have this one too.
      setBrewedLately((before) => before && [{ id, name, roaster }, ...before]);
    },
    get all() {
      const shots = all();
      return shots && withRatings(shots);
    },
    // Two that are shown at once, such as the preview and the screensaver, share an answer.
    askAll: () => (counting ??= count().finally(() => (counting = undefined))),
    async ask(coffee) {
      const question = (questions.get(coffee.id) ?? 0) + 1;
      questions.set(coffee.id, question);
      const shots = await askShots(transport, coffee, HOW_MANY, toSaved);
      if (!shots || questions.get(coffee.id) !== question) return;
      known = { ...known, [coffee.id]: shots };
      setSaved(known);
    },
    askLatest: (coffee) => askShots(transport, coffee, FEW, toEarlier),
    note(id, note) {
      const { seconds: _, weight: __, drink: ___, ...rating } = note;
      if (Object.keys(rating).length > 0) {
        said = { ...said, [id]: { ...NOT_RATED, ...ratingOf(id), ...rating } };
        setRatings(said);
      }
      const writer = writers.get(id) ?? createWriter(transport, id);
      writers.set(id, writer);
      return writer.write(note);
    },
    forget() {
      latelyQuestion.giveUp();
      // An answer that's on its way may be from before.
      earlier.forget();
      for (const [id, question] of questions) questions.set(id, question + 1);
    },
  };
}

/** Sends what's noted about one shot, in order, until Decaid has it. */
function createWriter(transport: Transport, id: ShotId) {
  let unsent: ShotNote = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let refusals = 0;
  let isSending = false;
  /** Decaid said no, and asking again sooner would only use up the tries. */
  let isWaitingToRetry = false;
  let waiting: (() => void)[] = [];

  async function send(): Promise<void> {
    if (isSending) return;
    isSending = true;
    isWaitingToRetry = false;
    const note = unsent;
    unsent = {};
    const answer = await transport.request("PUT /api/v1/shots/{id}", { params: { id }, body: toBody(note) });
    isSending = false;
    if (answer.type !== "ok") {
      // What was said since then counts, and not this.
      unsent = { ...note, ...unsent };
      if (answer.type === "refused" && ++refusals >= MOST_REFUSALS) {
        console.error("Decaid doesn't keep what's noted about a shot:", answer.reason);
        return finish();
      }
      isWaitingToRetry = true;
      clearTimeout(timer);
      timer = setTimeout(() => void send(), TRY_NOTE_AGAIN_MS);
      return;
    }
    refusals = 0;
    if (Object.keys(unsent).length > 0) return void send();
    finish();
  }
  function finish(): void {
    const all = waiting;
    waiting = [];
    for (const resolve of all) resolve();
  }
  return {
    write(note: ShotNote): Promise<void> {
      unsent = { ...unsent, ...note };
      // Whoever tapped a star may leave right after it. And every tablet that's open notes how long a shot ran: Decaid loses one of
      // two changes that come at the same moment, so that's sent before anybody can have said anything.
      if (!isWaitingToRetry) {
        clearTimeout(timer);
        timer = setTimeout(() => void send(), "notes" in unsent ? KEEP_NOTE_AFTER_MS : 0);
      }
      return new Promise((resolve) => waiting.push(resolve));
    },
  };
}

function toBody({ stars, tastes, notes, seconds, weight, drink }: ShotNote) {
  const ritual = {
    version: 1,
    ...(tastes ? { tastes } : {}),
    ...(seconds === undefined ? {} : { seconds }),
    ...(drink ? { drink: toNoted(drink) } : {}),
  };
  return {
    annotations: {
      // Decaid counts to 10.
      ...(stars === undefined ? {} : { enjoyment: stars * 2 }),
      ...(notes === undefined ? {} : { espressoNotes: notes }),
      ...(weight === undefined ? {} : { actualYield: weight }),
      // Decaid merges it with what other skins have there.
      extras: { ritual },
    },
  };
}

/** With `null` for what it doesn't have, or Decaid would keep what the drink had before it became another one. */
const toNoted = ({ style, milk, water, ...drink }: NotedDrink) => ({
  ...drink,
  style: style ?? null,
  milk: milk ? { ...milk, poured: milk.poured ?? null } : null,
  water: water ?? null,
});

async function askShots<Shot extends SavedShot>(
  transport: Transport,
  coffee: CoffeeAsked,
  limit: number,
  toShot: (raw: Raw) => Shot | undefined,
): Promise<readonly Shot[] | undefined> {
  const { id } = coffee;
  const answers = await Promise.all(
    queriesFor(coffee).map((which) => transport.request("GET /api/v1/shots", { query: { ...which, limit } })),
  );
  const found = new Map<string, Shot>();
  for (const answer of answers) {
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    if (!isRaw(body) || !Array.isArray(body.items)) return undefined;
    for (const raw of body.items.filter(isRaw)) {
      const shot = toShot(raw);
      const coffee = coffeeIn(raw);
      // A new coffee can have the name of an old one. And with a note that was left behind, it's any coffee but that one.
      if (shot && (coffee === undefined || (coffee.id === id) === coffee.isRight)) found.set(shot.id, shot);
    }
  }
  return [...found.values()].sort((a, b) => b.madeAt - a.madeAt).slice(0, limit);
}

async function askLately(transport: Transport): Promise<readonly BrewedCoffee[] | undefined> {
  const since = Date.now() - LATELY_MS;
  const found: BrewedCoffee[] = [];
  for (let page = 0; page < MOST_PAGES; page++) {
    const query = { limit: PAGE, offset: page * PAGE };
    const answer = await transport.request("GET /api/v1/shots", { query });
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    if (!isRaw(body) || !Array.isArray(body.items)) return undefined;
    // The latest come first.
    const shots = body.items.filter(isRaw);
    const recent = shots.filter(({ timestamp }) => typeof timestamp === "string" && Date.parse(timestamp) >= since);
    found.push(...recent.flatMap((raw) => toBrewed(raw) ?? []));
    if (recent.length < PAGE) break;
  }
  return found;
}

/** The latest come first, so it's over at a page with one that's known. That page may have notes that came later. */
async function askAll(
  transport: Transport,
  known: ReadonlyMap<ShotId, CountedShot>,
): Promise<ReadonlyMap<ShotId, CountedShot> | undefined> {
  const found = new Map(known);
  for (let offset = 0; ; offset += PAGE) {
    const answer = await transport.request("GET /api/v1/shots", { query: { limit: PAGE, offset } });
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    // All of them or none, or the totals would be wrong.
    if (!isRaw(body) || !Array.isArray(body.items)) return undefined;
    const shots = body.items.filter(isRaw).flatMap((raw) => toCounted(raw) ?? []);
    for (const shot of shots) found.set(shot.id, shot);
    if (body.items.length < PAGE || shots.some(({ id }) => known.has(id))) return found;
  }
}
