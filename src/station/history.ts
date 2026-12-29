import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { Coffee, CoffeeId } from "./coffees.ts";
import type { BurrsId } from "./grinder.ts";
import { toRecipe, type Recipe, type Workflow } from "./machine-messages.ts";
import { numberOf } from "./number-of.ts";
import { createQuestion } from "./question.ts";
import { textOf } from "./text-of.ts";

declare const isShotId: unique symbol;
/** What Decaid saves a shot as. */
export type ShotId = string & { readonly [isShotId]: true };

export type StarCount = 1 | 2 | 3 | 4 | 5;
export const TASTES = ["sour", "bitter", "thin", "strong"] as const;
export type Taste = (typeof TASTES)[number];

/** What somebody said about a shot. */
export interface Rating {
  readonly stars: StarCount | undefined;
  readonly tastes: readonly Taste[];
  readonly notes: string;
}
export const NOT_RATED: Rating = { stars: undefined, tastes: [], notes: "" };

/** A shot from before, as Decaid keeps it. */
export interface SavedShot {
  readonly id: ShotId;
  /** In ms. */
  readonly madeAt: number;
  readonly recipe: Recipe;
  /** What was in the cup. */
  readonly weight: number | undefined;
  /** Decaid only has it with all the measurements, so it's Ritual's own. Shots from another skin don't have it. */
  readonly seconds: number | undefined;
  readonly rating: Rating;
  /** `undefined` if nobody said. */
  readonly grinder: { readonly name: string; readonly burrs: BurrsId | undefined } | undefined;
}

/** What Ritual adds to a shot. What isn't in it stays as it is. */
export interface ShotNote extends Partial<Rating> {
  readonly seconds?: number;
  /** In the cup. Decaid has saved its own by then, and stops counting sooner. */
  readonly weight?: number;
}

/** Which coffee a shot was made with, as well as that shot says it. */
export interface BrewedCoffee {
  /** Only Ritual's own shots have it. */
  readonly id: CoffeeId | undefined;
  readonly name: string;
  readonly roaster: string;
}

export interface History {
  /** The coffee of every shot of the last `LATELY_MS`. `undefined` until Decaid has answered. */
  readonly brewedLately: readonly BrewedCoffee[] | undefined;
  askBrewedLately(): Promise<void>;
  /** The last shots of each coffee that was asked about, the latest first. */
  readonly of: Readonly<Record<CoffeeId, readonly SavedShot[]>>;
  /** What was said since Ritual was opened, also about shots that aren't in `of`. */
  readonly ratings: Readonly<Record<ShotId, Rating>>;
  /** Decaid doesn't announce new shots to skins. */
  ask(coffee: Pick<Coffee, "id" | "name" | "roaster">): Promise<void>;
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

/**
 * What counts as lately. It's a time and not a number of shots, so that a big bag that's long finished doesn't count for more than what
 * somebody drinks now.
 */
export const LATELY_MS = 30 * 86_400_000;
/** The most that Decaid gives at once. */
const PAGE = 100;
/** For a café. What's brewed the most is clear by then, and each page is a few hundred KB. */
const MOST_PAGES = 5;

type Raw = Partial<Record<string, unknown>>;

export function createHistory(transport: Transport): History & { forget(): void } {
  const [saved, setSaved] = createSignal<Readonly<Record<CoffeeId, readonly SavedShot[]>>>({});
  const [ratings, setRatings] = createSignal<Readonly<Record<ShotId, Rating>>>({});
  const [brewedLately, setBrewedLately] = createSignal<readonly BrewedCoffee[] | undefined>(undefined, {
    // So that asking again doesn't redraw anything when nothing changed.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const latelyQuestion = createQuestion(() => askLately(transport), setBrewedLately);
  const questions = new Map<CoffeeId, number>();
  const writers = new Map<ShotId, ReturnType<typeof createWriter>>();
  /** The same as `saved`, but up to date at once. */
  let known: Readonly<Record<CoffeeId, readonly SavedShot[]>> = {};
  let said: Readonly<Record<ShotId, Rating>> = {};

  const ratingOf = (id: ShotId) =>
    said[id] ??
    Object.values(known)
      .flat()
      .find((shot) => shot.id === id)?.rating;

  return {
    get of() {
      const now = ratings();
      const withRatings = (shots: readonly SavedShot[]) =>
        shots.map((shot) => (now[shot.id] ? { ...shot, rating: now[shot.id]! } : shot));
      return Object.fromEntries(Object.entries(saved()).map(([id, shots]) => [id, withRatings(shots)]));
    },
    get ratings() {
      return ratings();
    },
    get brewedLately() {
      return brewedLately();
    },
    askBrewedLately: () => latelyQuestion.ask(),
    async ask(coffee) {
      const question = (questions.get(coffee.id) ?? 0) + 1;
      questions.set(coffee.id, question);
      const shots = await askShots(transport, coffee);
      if (!shots || questions.get(coffee.id) !== question) return;
      known = { ...known, [coffee.id]: shots };
      setSaved(known);
    },
    note(id, note) {
      const { seconds: _, weight: __, ...rating } = note;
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

function toBody({ stars, tastes, notes, seconds, weight }: ShotNote) {
  const ritual = { version: 1, ...(tastes ? { tastes } : {}), ...(seconds === undefined ? {} : { seconds }) };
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

/** Decaid finds a coffee's shots by their bag, and those without one only by the name that it had. */
async function askShots(
  transport: Transport,
  { id, name, roaster }: Pick<Coffee, "id" | "name" | "roaster">,
): Promise<readonly SavedShot[] | undefined> {
  const names = { coffeeName: name, ...(roaster ? { coffeeRoaster: roaster } : {}) };
  const answers = await Promise.all(
    [{ beanId: id }, names].map((which) =>
      transport.request("GET /api/v1/shots", { query: { ...which, limit: HOW_MANY } }),
    ),
  );
  const found = new Map<string, SavedShot>();
  for (const answer of answers) {
    const body: unknown = answer.type === "ok" ? answer.body : undefined;
    if (!isRaw(body) || !Array.isArray(body.items)) return undefined;
    for (const raw of body.items.filter(isRaw)) {
      const shot = toSaved(raw);
      const coffee = coffeeIn(raw);
      // A new coffee can have the name of an old one. And with a note that was left behind, it's any coffee but that one.
      if (shot && (coffee === undefined || (coffee.id === id) === coffee.isRight)) found.set(shot.id, shot);
    }
  }
  return [...found.values()].sort((a, b) => b.madeAt - a.madeAt).slice(0, HOW_MANY);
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

function toBrewed(raw: Raw): BrewedCoffee | undefined {
  const { coffeeName, coffeeRoaster } = partOf(raw.workflow, "context");
  const noted = coffeeIn(raw);
  const id = noted?.isRight ? noted.id : undefined;
  const name = textOf(coffeeName);
  return id === undefined && name === undefined
    ? undefined
    : { id, name: name ?? "", roaster: textOf(coffeeRoaster) ?? "" };
}

const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const partOf = (value: unknown, name: string): Raw => {
  const part = isRaw(value) ? value[name] : undefined;
  return isRaw(part) ? part : {};
};
/** What Ritual said that a shot was made with. */
const ritualIn = ({ workflow }: Raw) => partOf(partOf(partOf(workflow, "context"), "extras"), "ritual");
/**
 * An app that changes the coffee doesn't know about Ritual's note, so the old one stays. The note says beside which values it was
 * written, and only counts as long as they're still there. An older one doesn't say.
 */
const isStillRight = (raw: Raw, fields: readonly ("coffeeName" | "grinderModel" | "grinderBurrs")[]): boolean => {
  const context = partOf(raw.workflow, "context");
  const noted = ritualIn(raw);
  return fields.every((field) => !(field in noted) || textOf(noted[field]) === textOf(context[field]));
};
function coffeeIn(raw: Raw): { readonly id: CoffeeId; readonly isRight: boolean } | undefined {
  const id = textOf(ritualIn(raw).coffeeId) as CoffeeId | undefined;
  return id && { id, isRight: isStillRight(raw, ["coffeeName"]) };
}

function toSaved(raw: Raw): SavedShot | undefined {
  const { id, timestamp, workflow, annotations } = raw;
  const madeAt = typeof timestamp === "string" ? new Date(timestamp).getTime() : NaN;
  if (typeof id !== "string" || Number.isNaN(madeAt)) return undefined;
  const notes = isRaw(annotations) ? annotations : {};
  const { seconds, tastes } = partOf(partOf(annotations, "extras"), "ritual");
  const grinder = textOf(partOf(workflow, "context").grinderModel);
  const isOnThese = isStillRight(raw, ["grinderModel", "grinderBurrs"]);
  const burrs = isOnThese ? (textOf(ritualIn(raw).burrsId) as BurrsId | undefined) : undefined;
  return {
    id: id as ShotId,
    madeAt,
    recipe: toRecipe((isRaw(workflow) ? workflow : {}) as Workflow),
    weight: numberOf(notes.actualYield),
    seconds: numberOf(seconds),
    rating: {
      stars: toStars(notes.enjoyment),
      tastes: TASTES.filter((taste) => Array.isArray(tastes) && tastes.includes(taste)),
      notes: textOf(notes.espressoNotes) ?? "",
    },
    grinder: grinder === undefined ? undefined : { name: grinder, burrs },
  };
}

function toStars(enjoyment: unknown): StarCount | undefined {
  const of10 = numberOf(enjoyment);
  // Others leave a 0 for what nobody rated.
  return of10 ? (Math.min(5, Math.max(1, Math.round(of10 / 2))) as StarCount) : undefined;
}
