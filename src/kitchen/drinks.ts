// The drinks, and how much milk or water somebody likes in each.

import { within, type Range } from "../components/range.ts";
import { grams, milliliters, type Grams, type Milliliters } from "./units.ts";
import { isParts, readList, type Parts } from "./kept.ts";
import type { LoadedProfile } from "../station/machine.ts";

/** Those that come with Ritual. */
export const STANDARD_DRINKS = [
  "ristretto",
  "espresso",
  "lungo",
  "macchiato",
  "cortado",
  "cappuccino",
  "flatWhite",
  "longBlack",
  "latte",
  "americano",
  "hotChocolate",
] as const;
export type StandardDrink = (typeof STANDARD_DRINKS)[number];
declare const isOwnDrink: unique symbol;
export type OwnDrinkId = string & { readonly [isOwnDrink]: true };
export type DrinkKind = StandardDrink | OwnDrinkId;

/** What goes in after the coffee. */
export type Addition = "milk" | "water";
/** By how much milk or water goes with the shot, and in this order in the menu. */
export type Section = "espresso" | "strong" | "mild" | "withoutCoffee";

/** What's in the cup, from the bottom up, as parts of it. */
export interface Cup {
  readonly coffee: number;
  readonly water: number;
  readonly milk: number;
  readonly foam: number;
}
export interface About {
  readonly name: string;
  readonly adds: Addition | undefined;
  /** Hot chocolate has no shot. */
  readonly hasCoffee: boolean;
  /**
   * How many times as much the milk is once it's foamed. What baristas go by, and nobody has measured it: a flat white has the
   * least foam, and a cappuccino clearly the most.
   */
  readonly growsTo: number;
  readonly section: Section;
  readonly cup: Cup;
}
const cup = (part: Partial<Cup>): Cup => ({ coffee: 0, water: 0, milk: 0, foam: 0, ...part });
const coffee = (name: string, filled: number): About => ({
  name,
  adds: undefined,
  hasCoffee: true,
  growsTo: 1,
  section: "espresso",
  cup: cup({ coffee: filled }),
});
const withMilk = (name: string, section: Section, growsTo: number, parts: Partial<Cup>): About => ({
  name,
  adds: "milk",
  hasCoffee: true,
  growsTo,
  section,
  cup: cup(parts),
});
const withWater = (name: string, section: Section, parts: Partial<Cup>): About => ({
  name,
  adds: "water",
  hasCoffee: true,
  growsTo: 1,
  section,
  cup: cup(parts),
});
const STANDARD: Readonly<Record<StandardDrink, About>> = {
  ristretto: coffee("Ristretto", 0.4),
  espresso: coffee("Espresso", 0.55),
  lungo: coffee("Lungo", 0.8),
  macchiato: withMilk("Macchiato", "strong", 1.5, { coffee: 0.5, foam: 0.16 }),
  cortado: withMilk("Cortado", "strong", 1.2, { coffee: 0.4, milk: 0.36, foam: 0.06 }),
  cappuccino: withMilk("Cappuccino", "strong", 1.5, { coffee: 0.24, milk: 0.4, foam: 0.36 }),
  flatWhite: withMilk("Flat White", "strong", 1.25, { coffee: 0.24, milk: 0.62, foam: 0.14 }),
  longBlack: withWater("Long Black", "strong", { coffee: 0.28, water: 0.6 }),
  latte: withMilk("Latte", "mild", 1.33, { coffee: 0.17, milk: 0.73, foam: 0.1 }),
  americano: withWater("Americano", "mild", { coffee: 0.2, water: 0.8 }),
  hotChocolate: {
    ...withMilk("Hot Chocolate", "withoutCoffee", 1.25, { coffee: 0.8, foam: 0.2 }),
    hasCoffee: false,
  },
};

export const MILK_AMOUNTS: Range = { min: 10, max: 300, step: 5 };
export const CHOCOLATE_AMOUNTS: Range = { min: 5, max: 80, step: 1 };
/** In ml. */
export const WATER_IN_DRINK = { min: milliliters(20), max: milliliters(250) } as const;

/** Water that's added to a drink. */
export interface AddedWater {
  readonly amount: Milliliters;
  readonly temperature: number;
  readonly flow: number;
}

/** What a drink's shot has of its own, or one coffee's in that drink. The rest is as its coffee is made. */
export interface OwnShot {
  /** How many times the dose, instead of a yield, so that it still fits another dose. */
  readonly ratio?: number | undefined;
  readonly dose?: number | undefined;
  readonly temperature?: number | undefined;
  /** Only one coffee's. A drink has it in its settings. */
  readonly profile?: OwnProfile | undefined;
}
export interface OwnProfile {
  /** All of it, so that it still works when the profile is changed or removed in Decaid. */
  readonly profile: LoadedProfile["profile"];
  /** What it brews at by itself. */
  readonly temperature: number | undefined;
}
export const hasOwnShot = (shot: OwnShot): boolean => Object.values(shot).some((value) => value !== undefined);

export interface DrinkSettings {
  /** How much of the milk goes into the cup, weighed cold. Steam adds water to it. */
  readonly milk: Grams;
  /** Seconds of steam for each gram, by milk, where this drink has a time of its own. */
  readonly ownTimes: Readonly<Record<string, number>>;
  readonly water: AddedWater;
  readonly shot: OwnShot;
  /** Without one, it's the espresso's. A coffee can have its own, and that one counts. */
  readonly profile?: OwnProfile | undefined;
}

/** One that somebody added. */
export interface OwnDrink extends DrinkSettings {
  readonly id: OwnDrinkId;
  readonly name: string;
  /** What it was made from. It has the same steps, and as much foam. */
  readonly like: StandardDrink;
}

export interface Drinks {
  readonly chosen: DrinkKind;
  readonly of: Readonly<Record<StandardDrink, DrinkSettings>>;
  readonly own: readonly OwnDrink[];
  readonly favorites: readonly DrinkKind[];
  /** Every one that has been made, the latest first. */
  readonly lately: readonly DrinkKind[];
  /** For each gram of milk. */
  readonly chocolate: number;
}

const settings = (milk: number, water = 150, shot: OwnShot = {}): DrinkSettings => ({
  milk: grams(milk),
  ownTimes: {},
  water: { amount: milliliters(water), temperature: 80, flow: 6 },
  shot,
});
export const FIRST_DRINKS: Drinks = {
  chosen: "espresso",
  of: {
    ristretto: settings(130, 150, { ratio: 1.5 }),
    espresso: settings(130),
    lungo: settings(130, 150, { ratio: 3 }),
    macchiato: settings(10),
    cortado: settings(40),
    cappuccino: settings(120),
    flatWhite: settings(130),
    longBlack: settings(130, 100),
    latte: settings(180),
    americano: settings(130),
    hotChocolate: settings(200),
  },
  own: [],
  favorites: [],
  lately: [],
  chocolate: 0.12,
};

/** What a usual shot weighs, in g. Only to tell how strong a drink is. */
const USUAL_SHOT = 36;
/** With this many times as much milk or water as coffee, a drink is mild. */
const MILD_FROM = 4;

const ownOf = (drinks: Drinks, kind: DrinkKind) => drinks.own.find(({ id }) => id === kind);
const isStandard = (kind: DrinkKind): kind is StandardDrink => (STANDARD_DRINKS as readonly string[]).includes(kind);
/** One that's gone is an espresso, which every other drink begins with. */
const standardOf = (kind: DrinkKind): StandardDrink => (isStandard(kind) ? kind : "espresso");
export const isThere = (drinks: Drinks, kind: DrinkKind): boolean =>
  isStandard(kind) || ownOf(drinks, kind) !== undefined;
export const allDrinks = (drinks: Drinks): readonly DrinkKind[] => [
  ...STANDARD_DRINKS,
  ...drinks.own.map(({ id }) => id),
];
/** What it's called and what's in it, before it has a name. */
export type NewDrink = Omit<OwnDrink, "id" | "name">;
/** The one that it was made from, or itself. */
export const madeLike = (drinks: Drinks, kind: DrinkKind): StandardDrink =>
  ownOf(drinks, kind)?.like ?? standardOf(kind);
export const ownDrink = ownOf;
export const settingsOf = (drinks: Drinks, kind: DrinkKind): DrinkSettings =>
  ownOf(drinks, kind) ?? drinks.of[standardOf(kind)];

/** What a drink is brewed with, unless its coffee has its own. Every other drink begins with an espresso. */
export const profileOf = (drinks: Drinks, kind: DrinkKind): OwnProfile | undefined =>
  settingsOf(drinks, kind).profile ?? drinks.of.espresso.profile;

export function aboutDrink(drinks: Drinks, kind: DrinkKind): About {
  const own = ownOf(drinks, kind);
  return own ? aboutOwn(own) : STANDARD[standardOf(kind)];
}
export function aboutOwn({ name, like, milk, water }: Pick<OwnDrink, "name" | "like" | "milk" | "water">): About {
  const about = STANDARD[like];
  if (!about.adds) return { ...about, name };
  const amount = about.adds === "milk" ? milk : water.amount;
  const section = !about.hasCoffee ? "withoutCoffee" : amount < USUAL_SHOT * MILD_FROM ? "strong" : "mild";
  return { ...about, name, section, cup: about.hasCoffee ? cupOf(about, amount) : about.cup };
}
/** As full as its amounts make it, next to a cup that's full at about a latte. */
function cupOf({ adds, growsTo }: About, amount: number): Cup {
  const foam = adds === "milk" ? amount * (growsTo - 1) : 0;
  const full = Math.max(USUAL_SHOT + amount + foam, 90);
  return cup({ coffee: USUAL_SHOT / full, [adds === "milk" ? "milk" : "water"]: amount / full, foam: foam / full });
}

/** How much milk to steam. A pitcher needs `least`, even when the drink doesn't. The rest is left over. */
export const steamedFor = ({ milk }: DrinkSettings, least: Grams): Grams => (milk > least ? milk : least);

/** How much chocolate a hot chocolate takes, in g. */
/** `rate` is how much each gram of milk takes. */
export const chocolateFor = (milk: number, rate: number): number => within(CHOCOLATE_AMOUNTS, milk * rate);

/** With one of them changed. */
export function withDrink(drinks: Drinks, kind: DrinkKind, part: Partial<DrinkSettings>): Drinks {
  if (isStandard(kind)) return { ...drinks, of: { ...drinks.of, [kind]: { ...drinks.of[kind], ...part } } };
  return { ...drinks, own: drinks.own.map((own) => (own.id === kind ? { ...own, ...part } : own)) };
}

export const madeLately = (drinks: Drinks, kind: DrinkKind): Drinks => ({
  ...drinks,
  lately: [kind, ...drinks.lately.filter((other) => other !== kind)],
});
export const likeOrNot = (drinks: Drinks, kind: DrinkKind): Drinks => ({
  ...drinks,
  favorites: drinks.favorites.includes(kind)
    ? drinks.favorites.filter((other) => other !== kind)
    : [...drinks.favorites, kind],
});

/** Without a drink that somebody had added. */
export function withoutDrink(drinks: Drinks, gone: OwnDrinkId): Drinks {
  const others = (kinds: readonly DrinkKind[]) => kinds.filter((kind) => kind !== gone);
  return {
    ...drinks,
    own: drinks.own.filter(({ id }) => id !== gone),
    chosen: drinks.chosen === gone ? (ownOf(drinks, gone)?.like ?? "espresso") : drinks.chosen,
    favorites: others(drinks.favorites),
    lately: others(drinks.lately),
  };
}

/** Without the times of a milk that's gone. */
export function withoutMilk(drinks: Drinks, id: string): Drinks {
  const drop = <T extends DrinkSettings>(one: T): T => {
    const { [id]: _, ...ownTimes } = one.ownTimes;
    return { ...one, ownTimes };
  };
  const of = Object.fromEntries(STANDARD_DRINKS.map((kind) => [kind, drop(drinks.of[kind])])) as Drinks["of"];
  return { ...drinks, of, own: drinks.own.map(drop) };
}

export function readDrinks(kept: Parts): Drinks {
  const of = isParts(kept.of) ? kept.of : {};
  const own = readList(kept.own, readOwn) ?? [];
  const drinks = {
    of: Object.fromEntries(
      STANDARD_DRINKS.map((kind) => [kind, readSettings(of[kind], FIRST_DRINKS.of[kind])]),
    ) as Drinks["of"],
    own,
    chocolate: positive(kept.chocolate, FIRST_DRINKS.chocolate),
  };
  const known = new Set<string>([...STANDARD_DRINKS, ...own.map(({ id }) => id)]);
  const kinds = (list: unknown) =>
    Array.isArray(list) ? list.filter((kind): kind is DrinkKind => typeof kind === "string" && known.has(kind)) : [];
  const [chosen = FIRST_DRINKS.chosen] = kinds([kept.chosen]);
  return { ...drinks, chosen, favorites: kinds(kept.favorites), lately: kinds(kept.lately) };
}

const positive = (value: unknown, otherwise: number) => (typeof value === "number" && value > 0 ? value : otherwise);
const positiveOrNone = (value: unknown) => (typeof value === "number" && value > 0 ? value : undefined);

function readOwn(kept: Parts): OwnDrink | undefined {
  const like = STANDARD_DRINKS.find((kind) => kind === kept.like);
  if (!like || typeof kept.id !== "string" || typeof kept.name !== "string") return undefined;
  const { shot: _, ...first } = FIRST_DRINKS.of[like];
  return { ...readSettings(kept, { ...first, shot: {} }), id: kept.id as OwnDrinkId, name: kept.name, like };
}

/** Something without steps can't be brewed with, so it isn't there. */
function readProfile(kept: unknown): OwnProfile | undefined {
  if (!isParts(kept) || !isParts(kept.profile) || !Array.isArray(kept.profile.steps)) return undefined;
  return { profile: kept.profile as unknown as OwnProfile["profile"], temperature: positiveOrNone(kept.temperature) };
}
export const readOwnShot = (kept: Parts): OwnShot => ({
  ratio: positiveOrNone(kept.ratio),
  dose: positiveOrNone(kept.dose),
  temperature: positiveOrNone(kept.temperature),
  profile: readProfile(kept.profile),
});

function readSettings(kept: unknown, first: DrinkSettings): DrinkSettings {
  if (!isParts(kept)) return first;
  const water = isParts(kept.water) ? kept.water : {};
  const times = isParts(kept.ownTimes) ? kept.ownTimes : {};
  const shot = isParts(kept.shot) ? readOwnShot(kept.shot) : first.shot;
  return {
    milk: grams(positive(kept.milk, first.milk)),
    ownTimes: Object.fromEntries(
      Object.entries(times).filter((entry): entry is [string, number] => positive(entry[1], 0) > 0),
    ),
    water: {
      amount: milliliters(positive(water.amount, first.water.amount)),
      temperature: positive(water.temperature, first.water.temperature),
      flow: positive(water.flow, first.water.flow),
    },
    shot: { ...shot, profile: undefined },
    // Until 0.5, it was a part of the shot.
    profile: readProfile(kept.profile) ?? shot.profile,
  };
}
