// What a number is of, and how it's shown. Ritual counts everything in one unit, which is also what Decaid and the machine use. Only what's
// on the screen is in the unit that somebody chose.

import { createContext, useContext } from "solid-js";
import { liveNumber, settledNumber, type Decimals } from "./quantity.ts";
import type { Range } from "./range.ts";

/** What somebody can choose. "oz" is a weight for coffee, and a volume for milk and water. */
export const UNIT_CHOICES = {
  weight: ["g", "oz"],
  /** In the pitcher, which can be on a scale, or has lines. */
  milk: ["g", "ml", "oz"],
  drinkMilk: ["ml", "oz"],
  water: ["ml", "oz"],
  temperature: ["°C", "°F"],
  pressure: ["bar", "psi"],
  tank: ["mm", "in"],
} as const;
export type UnitKey = keyof typeof UNIT_CHOICES;
export type UnitChoices = { readonly [Key in UnitKey]: (typeof UNIT_CHOICES)[Key][number] };

/** What Ritual counts in. Milk is always in g, and its volume is worked out. */
export const COUNTED_IN = {
  weight: "g",
  milk: "g",
  drinkMilk: "ml",
  water: "ml",
  temperature: "°C",
  pressure: "bar",
  tank: "mm",
} as const satisfies UnitChoices;

/** Milk is weighed, so its volume needs to know which milk. */
export interface MilkKind {
  /** In g for each ml. */
  readonly density: number;
  /** What's in the drink, or what's poured up to a pitcher's lines. Left out for what's in the pitcher, which can be weighed. */
  readonly asVolume?: "inDrink" | "byLines";
}

/** For what goes into the drink: nobody has it on a scale. What's in the pitcher is weighed. */
export const inVolume = ({ density }: MilkKind): MilkKind => ({ density, asVolume: "inDrink" });
/** For what's poured without a scale. */
export const byLines = ({ density }: MilkKind): MilkKind => ({ density, asVolume: "byLines" });

/**
 * What a number is of, so that one is never shown without its unit, nor in the wrong one:
 *
 * - `weight`, in g: coffee, and whatever else is on the scale.
 * - `heap`, in g too: a weight of which only the whole grams matter, such as what's left in a bag.
 * - `water`, in ml. `temperature`, in °C. `warmer` is how much warmer something is, in °C too. `pressure`, in bar.
 * - `tank`, in mm: how high the water stands in it.
 * - A milk, in g. What's in the pitcher and what's in the drink each have a unit.
 * - Those that have only one unit, and "none" for what has no unit, such as grind, because every grinder counts in its own way.
 */
export type Kind =
  "heap" | "weight" | "water" | "temperature" | "warmer" | "pressure" | "tank" | MilkKind | "s" | "ml/s" | "%" | "none";

/** For tables that say what each number is of. "milk" is what's for the drink, and "pitcher" what's steamed, which somebody weighs. */
export type KindName = Exclude<Kind, MilkKind> | "milk" | "pitcher";

/** A number with what it's of. */
export interface Quantity {
  readonly value: number;
  readonly kind: Kind;
}

/** How something is shown. */
interface View {
  /** Right after the number. */
  readonly unit: string;
  /** Of something that was set, which leaves out those that are 0, and of something that's being measured. */
  readonly settled: Decimals;
  readonly live: Decimals;
  /** Left out if it's shown as it's counted. */
  readonly convert?: Conversion;
}
interface Conversion {
  readonly from: (value: number) => number;
  readonly to: (shown: number) => number;
  /** What a step can be. The first that's no smaller than the usual step is taken. Left out if the steps stay what they are. */
  readonly steps?: readonly number[];
}

const times = (factor: number, steps?: readonly number[]): Conversion => ({
  from: (value) => value * factor,
  to: (shown) => shown / factor,
  ...(steps && { steps }),
});
export const GRAMS_IN_OUNCE = 28.3495;
/** One US fluid ounce. */
export const ML_IN_OUNCE = 29.5735;
const PSI_IN_BAR = 14.5038;
const MM_IN_INCH = 25.4;
const F_IN_C = 1.8;
const F_AT_FREEZING = 32;
const OUNCE_STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5];
const TENTHS = [0.1, 0.2, 0.5];
const DEGREE = [1];

const plain = (unit: string, live: Decimals = 1): View => ({ unit, settled: 1, live });
const FIXED: Readonly<Record<Extract<Kind, "s" | "ml/s" | "%" | "none">, View>> = {
  s: plain("s", 0),
  "ml/s": plain("ml/s"),
  "%": plain("%", 0),
  none: plain(""),
};
const WEIGHT: Readonly<Record<UnitChoices["weight"], View>> = {
  g: plain("g"),
  oz: { unit: "oz", settled: 2, live: 2, convert: times(1 / GRAMS_IN_OUNCE, OUNCE_STEPS) },
};
const HEAP: Readonly<Record<UnitChoices["weight"], View>> = {
  g: { unit: "g", settled: 0, live: 0 },
  oz: { unit: "oz", settled: 1, live: 1, convert: times(1 / GRAMS_IN_OUNCE, TENTHS) },
};
const WATER: Readonly<Record<UnitChoices["water"], View>> = {
  ml: { unit: "ml", settled: 0, live: 0 },
  oz: { unit: "oz", settled: 1, live: 1, convert: times(1 / ML_IN_OUNCE, TENTHS) },
};
const TEMPERATURE: Readonly<Record<UnitChoices["temperature"], View>> = {
  "°C": plain("°", 0),
  "°F": {
    unit: "°",
    settled: 0,
    live: 0,
    convert: {
      from: (value) => value * F_IN_C + F_AT_FREEZING,
      to: (shown) => (shown - F_AT_FREEZING) / F_IN_C,
      steps: DEGREE,
    },
  },
};
const WARMER: Readonly<Record<UnitChoices["temperature"], View>> = {
  "°C": plain("°"),
  "°F": { unit: "°", settled: 0, live: 0, convert: times(F_IN_C, DEGREE) },
};
const PRESSURE: Readonly<Record<UnitChoices["pressure"], View>> = {
  bar: plain("bar"),
  psi: { unit: "psi", settled: 0, live: 0, convert: times(PSI_IN_BAR) },
};
const TANK: Readonly<Record<UnitChoices["tank"], View>> = {
  mm: plain("mm", 0),
  // The machine only knows whole millimeters, so the steps stay those.
  in: { unit: "in", settled: 2, live: 2, convert: times(1 / MM_IN_INCH) },
};
const MILK: Readonly<Record<UnitChoices["milk"], (milk: MilkKind) => View>> = {
  g: () => plain("g", 0),
  ml: ({ density }) => ({ unit: "ml", settled: 0, live: 0, convert: times(1 / density, [1, 5, 10]) }),
  // A pitcher is on a scale, where "oz" alone would be taken for a weight.
  oz: ({ density }) => ({
    unit: " fl oz",
    settled: 1,
    live: 1,
    convert: times(1 / density / ML_IN_OUNCE, TENTHS),
  }),
};

function milkUnit({ asVolume }: MilkKind, { milk, drinkMilk }: UnitChoices): UnitChoices["milk"] {
  if (asVolume === "inDrink") return drinkMilk;
  // Without a scale, grams don't help.
  return asVolume === "byLines" && milk === "g" ? drinkMilk : milk;
}

function viewOf(kind: Kind, choices: UnitChoices): View {
  if (typeof kind === "object") return MILK[milkUnit(kind, choices)](kind);
  switch (kind) {
    case "weight":
      return WEIGHT[choices.weight];
    case "heap":
      return HEAP[choices.weight];
    case "water":
      return WATER[choices.water];
    case "temperature":
      return TEMPERATURE[choices.temperature];
    case "warmer":
      return WARMER[choices.temperature];
    case "pressure":
      return PRESSURE[choices.pressure];
    case "tank":
      return TANK[choices.tank];
    default:
      return FIXED[kind];
  }
}

/** Whoever chose °F and sets 199° gets 93°C, and not 92.8. */
const ROUND_NUMBERS = [1, 0.5, 0.1];
/** 0.1 + 0.2 isn't quite 0.3 on a computer. */
const NEARLY = 1e-6;
const tidy = (value: number) => Number(value.toFixed(3));

export interface Units {
  readonly now: UnitChoices;
  /** Right after a number: "g". */
  name(kind: Kind): string;
  /** A number that somebody set, or that's over: "18", and not "18.0", but "18.1". */
  number(kind: Kind, value: number): string;
  /** One that's being measured. It keeps its decimals, so that its width doesn't jump about. */
  live(kind: Kind, value: number): string;
  /** "18g". */
  written(kind: Kind, value: number): string;
  writtenLive(kind: Kind, value: number): string;
  /** A temperature that's going up, rounded down, because "93°" has to mean that it's there. */
  writtenReached(temperature: number): string;
  /** As it's shown, but not rounded. */
  shown(kind: Kind, value: number): number;
  /** What Ritual counts, from what's shown: the roundest that looks the same. */
  counted(kind: Kind, shown: number): number;
  /** What can be set, as it's shown. Its ends and its steps are round there. */
  range(kind: Kind, range: Range): Range;
}

/** `choices` is read each time, so what's on the screen follows it. */
export function createUnits(choices: () => UnitChoices): Units {
  const view = (kind: Kind) => viewOf(kind, choices());
  const shown = (kind: Kind, value: number) => view(kind).convert?.from(value) ?? value;
  const number = (kind: Kind, value: number) => settledNumber(shown(kind, value), view(kind).settled);
  const live = (kind: Kind, value: number) => liveNumber(shown(kind, value), view(kind).live);
  return {
    get now() {
      return choices();
    },
    name: (kind) => view(kind).unit,
    number,
    live,
    written: (kind, value) => number(kind, value) + view(kind).unit,
    writtenLive: (kind, value) => live(kind, value) + view(kind).unit,
    writtenReached: (temperature) => Math.floor(shown("temperature", temperature) + NEARLY) + view("temperature").unit,
    shown,
    counted(kind, value) {
      const { convert, settled } = view(kind);
      if (!convert) return value;
      const exact = convert.to(value);
      const looks = settledNumber(value, settled);
      for (const round of ROUND_NUMBERS) {
        const rounded = tidy(Math.round(exact / round) * round);
        if (number(kind, rounded) === looks) return rounded;
      }
      return exact;
    },
    range(kind, range) {
      const { convert } = view(kind);
      if (!convert) return range;
      const [min, max] = [convert.from(range.min), convert.from(range.max)];
      const { steps } = convert;
      const usual = convert.from(range.step) - convert.from(0);
      if (!steps) return { min, max, step: usual };
      const step = steps.find((each) => each >= usual) ?? steps[steps.length - 1]!;
      return {
        min: tidy(Math.ceil(min / step - NEARLY) * step),
        max: tidy(Math.floor(max / step + NEARLY) * step),
        step,
      };
    },
  };
}

/** Without a choice, everything is shown as it's counted. */
export const UnitsContext = createContext<Units>(createUnits(() => COUNTED_IN));
export const useUnits = (): Units => useContext(UnitsContext);
