// What Decaid sends about a shot that it saved, as Ritual's own types.

import type { Profile as DecaidProfile } from "../../.decaid/rest.ts";
import type { CoffeeId } from "./coffees.ts";
import type { BurrsId } from "./grinder.ts";
import { toRecipe, type Recipe, type Workflow } from "./machine-messages.ts";
import { numberOf } from "./number-of.ts";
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

/** Which coffee a shot was made with, as well as that shot says it. */
export interface BrewedCoffee {
  /** Only Ritual's own shots have it. */
  readonly id: CoffeeId | undefined;
  readonly name: string;
  readonly roaster: string;
}

/**
 * The drink that a shot went into, as Ritual notes it with the shot. Decaid has no place for that. It has names too, because somebody may
 * remove the drink or the milk later.
 */
export interface NotedDrink {
  readonly kind: string;
  readonly name: string;
  /** The drink that comes with Ritual that it's like, or that it is. */
  readonly like: string;
  readonly style: { readonly id: string; readonly name: string } | undefined;
  readonly milk: NotedMilk | undefined;
  readonly water: NotedWater | undefined;
}
export interface NotedMilk {
  readonly id: string;
  readonly name: string;
  /** In g for each ml. */
  readonly density: number;
  /** In g, for the drink. */
  readonly inDrink: number;
  /** What was steamed, in g. `undefined` if nobody weighed it. */
  readonly poured: number | undefined;
  /** Of steam. */
  readonly seconds: number;
}
export interface NotedWater {
  /** In ml. */
  readonly amount: number;
  readonly temperature: number;
}

/** A shot from before with everything around it, whatever its coffee. */
export interface EarlierShot extends SavedShot {
  readonly coffee: BrewedCoffee | undefined;
  /** `undefined` for one from another skin, or from before Ritual noted it. */
  readonly drink: NotedDrink | undefined;
  /** All of it, so that it can be brewed again when it's gone from Decaid's list. */
  readonly profile: DecaidProfile | undefined;
}

/** One among all of them, for counting. Without the profile itself, because there can be thousands. */
export interface CountedShot extends Omit<EarlierShot, "profile"> {
  readonly profileTitle: string | undefined;
}
export function toCounted(raw: Raw): CountedShot | undefined {
  const shot = toEarlier(raw);
  if (!shot) return undefined;
  const { profile, ...counted } = shot;
  return { ...counted, profileTitle: textOf(profile?.title) };
}

export function toBrewed(raw: Raw): BrewedCoffee | undefined {
  const { coffeeName, coffeeRoaster } = partOf(raw.workflow, "context");
  const noted = coffeeIn(raw);
  const id = noted?.isRight ? noted.id : undefined;
  const name = textOf(coffeeName);
  return id === undefined && name === undefined
    ? undefined
    : { id, name: name ?? "", roaster: textOf(coffeeRoaster) ?? "" };
}

export type Raw = Partial<Record<string, unknown>>;
export const isRaw = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);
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
export function coffeeIn(raw: Raw): { readonly id: CoffeeId; readonly isRight: boolean } | undefined {
  const id = textOf(ritualIn(raw).coffeeId) as CoffeeId | undefined;
  return id && { id, isRight: isStillRight(raw, ["coffeeName"]) };
}

export function toSaved(raw: Raw): SavedShot | undefined {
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

export function toEarlier(raw: Raw): EarlierShot | undefined {
  const shot = toSaved(raw);
  const { profile } = isRaw(raw.workflow) ? raw.workflow : {};
  return (
    shot && {
      ...shot,
      coffee: toBrewed(raw),
      drink: toDrink(partOf(partOf(raw.annotations, "extras"), "ritual").drink),
      profile: isRaw(profile) && Array.isArray(profile.steps) ? (profile as unknown as DecaidProfile) : undefined,
    }
  );
}

function toDrink(noted: unknown): NotedDrink | undefined {
  if (!isRaw(noted)) return undefined;
  const [kind, name] = [textOf(noted.kind), textOf(noted.name)];
  if (kind === undefined || name === undefined) return undefined;
  const style = { id: textOf(partOf(noted, "style").id), name: textOf(partOf(noted, "style").name) };
  return {
    kind,
    name,
    like: textOf(noted.like) ?? kind,
    style: style.id === undefined || style.name === undefined ? undefined : { id: style.id, name: style.name },
    milk: toMilk(partOf(noted, "milk")),
    water: toWater(partOf(noted, "water")),
  };
}
function toMilk(noted: Raw): NotedMilk | undefined {
  const [id, name] = [textOf(noted.id), textOf(noted.name)];
  const { density, inDrink, poured, seconds } = noted;
  const [perMl, grams, steamed] = [numberOf(density), numberOf(inDrink), numberOf(seconds)];
  if (id === undefined || name === undefined || !perMl || grams === undefined || steamed === undefined)
    return undefined;
  return { id, name, density: perMl, inDrink: grams, poured: numberOf(poured), seconds: steamed };
}
function toWater(noted: Raw): NotedWater | undefined {
  const [amount, temperature] = [numberOf(noted.amount), numberOf(noted.temperature)];
  return amount === undefined || temperature === undefined ? undefined : { amount, temperature };
}
