// The drinks, and how much milk or water somebody likes in each.

import { within, type Range } from "../components/range.ts";
import { isParts, type Parts } from "./kept.ts";

export const DRINK_KINDS = ["espresso", "flatWhite", "cappuccino", "latte", "americano", "hotChocolate"] as const;
export type DrinkKind = (typeof DRINK_KINDS)[number];

/** What goes in after the coffee. */
export type Addition = "milk" | "water";

interface About {
  readonly name: string;
  readonly adds: Addition | undefined;
  /** Hot chocolate has no shot. */
  readonly hasCoffee: boolean;
  /** What's in the cup, from the bottom up, as parts of it. */
  readonly cup: { readonly coffee: number; readonly water: number; readonly milk: number; readonly foam: number };
}
export const DRINKS: Readonly<Record<DrinkKind, About>> = {
  espresso: {
    name: "Espresso",
    adds: undefined,
    hasCoffee: true,
    cup: { coffee: 1, water: 0, milk: 0, foam: 0 },
  },
  flatWhite: {
    name: "Flat White",
    adds: "milk",
    hasCoffee: true,
    cup: { coffee: 0.24, water: 0, milk: 0.62, foam: 0.14 },
  },
  cappuccino: {
    name: "Cappuccino",
    adds: "milk",
    hasCoffee: true,
    cup: { coffee: 0.24, water: 0, milk: 0.4, foam: 0.36 },
  },
  latte: { name: "Latte", adds: "milk", hasCoffee: true, cup: { coffee: 0.17, water: 0, milk: 0.73, foam: 0.1 } },
  americano: {
    name: "Americano",
    adds: "water",
    hasCoffee: true,
    cup: { coffee: 0.2, water: 0.8, milk: 0, foam: 0 },
  },
  hotChocolate: {
    name: "Hot Chocolate",
    adds: "milk",
    hasCoffee: false,
    cup: { coffee: 0.8, water: 0, milk: 0, foam: 0.2 },
  },
};

export const MILK_AMOUNTS: Range = { min: 50, max: 300, step: 5 };
export const CHOCOLATE_AMOUNTS: Range = { min: 5, max: 80, step: 1 };
/** In ml. */
export const WATER_IN_DRINK = { min: 20, max: 250 } as const;

/** Water that's added to a drink. */
export interface AddedWater {
  /** In ml. */
  readonly amount: number;
  readonly temperature: number;
  readonly flow: number;
}

export interface DrinkSettings {
  /** What goes into the cup, in g. */
  readonly milk: number;
  /** What's steamed, in g, if somebody wants something else than `steamedFor` says. */
  readonly steams?: number | undefined;
  /** Seconds of steam for each gram, by milk, where this drink has a time of its own. */
  readonly ownTimes: Readonly<Record<string, number>>;
  readonly water: AddedWater;
}

export interface Drinks {
  readonly chosen: DrinkKind;
  readonly of: Readonly<Record<DrinkKind, DrinkSettings>>;
  /** For each gram of milk. */
  readonly chocolate: number;
}

const settings = (milk: number): DrinkSettings => ({
  milk,
  ownTimes: {},
  water: { amount: 150, temperature: 80, flow: 6 },
});
export const FIRST_DRINKS: Drinks = {
  chosen: "espresso",
  of: {
    espresso: settings(130),
    flatWhite: settings(130),
    cappuccino: settings(120),
    latte: settings(180),
    americano: settings(130),
    hotChocolate: settings(200),
  },
  chocolate: 0.12,
};

/** How much milk to steam, in g. A pitcher needs `least`, even when the drink doesn't. The rest is left over. */
export const steamedFor = ({ milk, steams }: DrinkSettings, least: number): number => steams ?? Math.max(milk, least);

/** With another amount in the drink. What's steamed can't be less. */
export const withMilkIn = ({ steams }: DrinkSettings, milk: number): Partial<DrinkSettings> => ({
  milk,
  steams: steams === undefined ? undefined : Math.max(steams, milk),
});

/** With another amount to steam, also below `least`. There can't be more in the drink. */
export function withMilkSteamed(now: DrinkSettings, steams: number, least: number): Partial<DrinkSettings> {
  const milk = Math.min(now.milk, steams);
  // Then it follows the drink and the pitcher again.
  return { milk, steams: steams === Math.max(milk, least) ? undefined : steams };
}

/** How much chocolate a hot chocolate takes, in g. */
export const chocolateFor = ({ of, chocolate }: Drinks): number =>
  within(CHOCOLATE_AMOUNTS, of.hotChocolate.milk * chocolate);

/** With one of them changed. */
export const withDrink = (drinks: Drinks, kind: DrinkKind, part: Partial<DrinkSettings>): Drinks => ({
  ...drinks,
  of: { ...drinks.of, [kind]: { ...drinks.of[kind], ...part } },
});

/** Without a milk that's gone. */
export function withoutMilk(of: Drinks["of"], id: string): Drinks["of"] {
  const drop = (kind: DrinkKind) => {
    const { [id]: _, ...ownTimes } = of[kind].ownTimes;
    return [kind, { ...of[kind], ownTimes }];
  };
  return Object.fromEntries(DRINK_KINDS.map(drop)) as Drinks["of"];
}

export function readDrinks(kept: Parts): Drinks {
  const of = isParts(kept.of) ? kept.of : {};
  const read = (kind: DrinkKind) => [kind, readSettings(of[kind], FIRST_DRINKS.of[kind])];
  return {
    chosen: DRINK_KINDS.find((kind) => kind === kept.chosen) ?? FIRST_DRINKS.chosen,
    of: Object.fromEntries(DRINK_KINDS.map(read)) as Drinks["of"],
    chocolate: positive(kept.chocolate, FIRST_DRINKS.chocolate),
  };
}

const positive = (value: unknown, otherwise: number) => (typeof value === "number" && value > 0 ? value : otherwise);

function readSettings(kept: unknown, first: DrinkSettings): DrinkSettings {
  if (!isParts(kept)) return first;
  const water = isParts(kept.water) ? kept.water : {};
  const times = isParts(kept.ownTimes) ? kept.ownTimes : {};
  return {
    milk: positive(kept.milk, first.milk),
    steams: positive(kept.steams, 0) || undefined,
    ownTimes: Object.fromEntries(
      Object.entries(times).filter((entry): entry is [string, number] => positive(entry[1], 0) > 0),
    ),
    water: {
      amount: positive(water.amount, first.water.amount),
      temperature: positive(water.temperature, first.water.temperature),
      flow: positive(water.flow, first.water.flow),
    },
  };
}
