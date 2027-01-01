// Sorting and filtering a list of coffees. What's known about each one is collected once, and everything here goes by that.

import { createEffect, createMemo, createSignal } from "solid-js";
import { COFFEE_SORTS, USUAL_ORDER, type CoffeeSort } from "../kitchen/coffee-sort.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { folded } from "../kitchen/renames.ts";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import type { CountedShot } from "../station/history.ts";
import { PROCESSES, processesOf, roastOf } from "./coffee-groups.ts";
import { inWords } from "./coffee-order.ts";
import { mostWritten, ROAST_LEVELS } from "./known-words.ts";
import type { Naming } from "./naming.ts";
import { useShelf } from "./shelf.ts";

/** With no more than this many, each is found at a glance, and none is worth showing twice. */
export const FEW = 6;

export const FILTERS = ["stock", "roast", "process", "rating", "roaster", "country"] as const;
export type Filter = (typeof FILTERS)[number];

/** What a coffee's shots say about it. */
export interface Brewed {
  readonly times: number;
  /** In ms. */
  readonly lastAt: number;
  /** On average, of those that were rated. */
  readonly stars: number | undefined;
  readonly rated: number;
}

/** What's known about a coffee. `undefined` for what isn't known yet, such as its shots while they're on their way. */
export interface Known {
  readonly coffee: Coffee;
  readonly hasBag: boolean | undefined;
  readonly left: number | undefined;
  readonly roastedAt: number | undefined;
  readonly roastLevel: string | undefined;
  readonly brewed: Brewed | undefined;
}

const NOT_BREWED: Brewed = { times: 0, lastAt: 0, stars: undefined, rated: 0 };

/** Every shot there is, by its coffee. */
export function brewedOf(shots: readonly CountedShot[], { coffeeOf }: Naming): ReadonlyMap<CoffeeId, Brewed> {
  const sums = new Map<CoffeeId, { times: number; lastAt: number; stars: number; rated: number }>();
  for (const { coffee, madeAt, rating } of shots) {
    const id = coffee && coffeeOf(coffee)?.id;
    if (id === undefined) continue;
    const sum = sums.get(id) ?? { times: 0, lastAt: 0, stars: 0, rated: 0 };
    sum.times++;
    sum.lastAt = Math.max(sum.lastAt, madeAt);
    if (rating.stars !== undefined) {
      sum.stars += rating.stars;
      sum.rated++;
    }
    sums.set(id, sum);
  }
  return new Map(
    [...sums].map(([id, { stars, ...sum }]) => [id, { ...sum, stars: sum.rated > 0 ? stars / sum.rated : undefined }]),
  );
}

/** What's said as 4 stars counts as 4, although it's 3.96. */
const inTenths = (stars: number) => Math.round(stars * 10) / 10;

function ratingsOf({ stars }: Brewed): readonly string[] {
  if (stars === undefined) return ["Not rated"];
  return [4, 3].filter((least) => inTenths(stars) >= least).map((least) => `${least} stars and up`);
}
/** A blend can be from several countries. */
const partsOf = (text: string | undefined) => (text ?? "").split(",").filter((part) => part.trim() !== "");
const orNotSet = (texts: readonly string[]) => (texts.length > 0 ? texts : ["Not set"]);

/** Which choices of a filter a coffee belongs to. None while that isn't known. */
function choicesOf(filter: Filter, { coffee, hasBag, roastLevel, brewed }: Known): readonly string[] {
  switch (filter) {
    case "stock":
      return hasBag === undefined ? [] : [hasBag ? "Open bag" : "No open bag"];
    case "roast":
      return [roastOf(roastLevel)];
    case "process":
      return processesOf(coffee.processing);
    case "rating":
      return brewed ? ratingsOf(brewed) : [];
    case "roaster":
      return orNotSet(partsOf(coffee.roaster).length > 0 ? [coffee.roaster] : []);
    case "country":
      return orNotSet(partsOf(coffee.country));
  }
}

/** In the order that they're shown. What people write themselves goes by the alphabet. */
function orderOf(filter: Filter, all: readonly string[]): readonly string[] {
  switch (filter) {
    case "stock":
      return ["Open bag", "No open bag"];
    case "roast":
      return [...ROAST_LEVELS, "Other", "Not set"];
    case "process":
      return [...PROCESSES, "Other", "Not set"];
    case "rating":
      return ["4 stars and up", "3 stars and up", "Not rated"];
    case "roaster":
    case "country": {
      const written = mostWritten(all.filter((each) => each !== "Not set"));
      return [...[...written].sort(inWords), "Not set"];
    }
  }
}

/** What's chosen of each filter. Of one, any will do. Of several filters, a coffee needs one of each. */
export type Chosen = Readonly<Partial<Record<Filter, readonly string[]>>>;

const isIn = (choices: readonly string[], chosen: string) => choices.some((each) => folded(each) === folded(chosen));

export function fits(known: Known, chosen: Chosen, besides?: Filter): boolean {
  return FILTERS.every((filter) => {
    const its = chosen[filter] ?? [];
    if (filter === besides || its.length === 0) return true;
    const choices = choicesOf(filter, known);
    return its.some((each) => isIn(choices, each));
  });
}

export interface FilterChoice {
  readonly name: string;
  /** How many coffees somebody would see with it, if it's the only one of this filter. */
  readonly count: number;
  readonly isChosen: boolean;
}

/** None if all coffees are the same in this, because then there's nothing to choose. */
export function choicesFor(filter: Filter, all: readonly Known[], chosen: Chosen): readonly FilterChoice[] {
  const of = all.map((known) => ({ choices: choicesOf(filter, known), isLeft: fits(known, chosen, filter) }));
  const its = chosen[filter] ?? [];
  const names = orderOf(
    filter,
    of.flatMap(({ choices }) => choices),
  ).filter((name) => its.includes(name) || of.some(({ choices }) => isIn(choices, name)));
  const differs = names.some((name) => of.some(({ choices }) => !isIn(choices, name)));
  if (!differs && its.length === 0) return [];
  return names.map((name) => ({
    name,
    count: of.filter(({ choices, isLeft }) => isLeft && isIn(choices, name)).length,
    isChosen: its.includes(name),
  }));
}

/** What isn't known comes last. Of two that are the same, the one that came first stays first. */
export function sortedBy(sort: CoffeeSort, all: readonly Known[]): readonly Known[] {
  if (sort === "roaster") return all;
  if (sort === "name") return [...all].sort((a, b) => inWords(a.coffee.name, b.coffee.name));
  const rank = (known: Known): number => rankOf(sort, known) ?? -Infinity;
  // Two that aren't known would be NaN apart.
  return [...all].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)));
}

/** The highest comes first. */
function rankOf(sort: Exclude<CoffeeSort, "roaster" | "name">, known: Known): number | undefined {
  const { left, roastedAt, brewed } = known;
  switch (sort) {
    case "lastBrewed":
      return brewed?.lastAt;
    case "mostBrewed":
      return brewed?.times;
    case "bestRated":
      return brewed?.stars;
    case "roastDate":
      return roastedAt;
    case "leastLeft":
      return left === undefined ? undefined : -left;
  }
}

/** One list of coffees, and how somebody wants to see it. */
export interface Arranging {
  /** Whether there are enough coffees to need it. */
  readonly isWorthIt: boolean;
  /** Before any filter. */
  readonly all: readonly Known[];
  readonly shown: readonly Known[];
  readonly sort: CoffeeSort;
  readonly sorts: readonly CoffeeSort[];
  sortBy(sort: CoffeeSort): void;
  /** In the order that they're shown. */
  readonly chosen: readonly { readonly filter: Filter; readonly name: string }[];
  choicesFor(filter: Filter): readonly FilterChoice[];
  toggle(filter: Filter, name: string): void;
  clear(): void;
}

export function createArranging(only?: () => ((coffee: Coffee) => boolean) | undefined): Arranging {
  const { history } = useStation();
  const { coffeeOrder } = useKitchen();
  const shelf = useShelf();
  const [chosen, setChosen] = createSignal<Chosen>({});
  const brewed = createMemo(() => history.all && brewedOf(history.all, shelf.naming));
  const all = createMemo((): readonly Known[] => {
    const its = only?.();
    const coffees = shelf.all ?? [];
    return (its ? coffees.filter(its) : coffees).map((coffee) => {
      const bags = shelf.bagsOf(coffee);
      const roasted = [...bags, ...(coffee.finished ? [coffee.finished] : [])];
      return {
        coffee,
        hasBag: shelf.countsBags ? bags.length > 0 : undefined,
        left: shelf.countsBags ? bags[0]?.left : undefined,
        roastedAt: bags[0]?.roastedAt,
        roastLevel: roasted.find(({ roastLevel }) => roastLevel !== undefined)?.roastLevel,
        brewed: brewed() && (brewed()!.get(coffee.id) ?? NOT_BREWED),
      };
    });
  });
  const isWorthIt = createMemo(() => all().length > FEW);
  // What they were rated, and when they were brewed. The first time, that's a lot to read, so only where there's something to sort.
  createEffect(isWorthIt, (worth) => {
    if (worth) void history.askAll();
  });
  const sorts = () => COFFEE_SORTS.filter((each) => each !== "leastLeft" || shelf.countsBags);
  // Without the button, nobody could change it back.
  const sort = () => {
    const { sort: kept } = coffeeOrder.now;
    return isWorthIt() && sorts().includes(kept) ? kept : USUAL_ORDER.sort;
  };
  const filters = createMemo((): Chosen => (isWorthIt() ? chosen() : {}));
  const shown = createMemo(() =>
    sortedBy(
      sort(),
      all().filter((known) => fits(known, filters())),
    ),
  );
  return {
    get isWorthIt() {
      return isWorthIt();
    },
    get all() {
      return all();
    },
    get shown() {
      return shown();
    },
    get sort() {
      return sort();
    },
    get sorts() {
      return sorts();
    },
    sortBy: (next) => coffeeOrder.change((now) => ({ ...now, sort: next })),
    get chosen() {
      return FILTERS.flatMap((filter) => (filters()[filter] ?? []).map((name) => ({ filter, name })));
    },
    choicesFor: (filter) => choicesFor(filter, all(), filters()),
    toggle(filter, name) {
      setChosen((now) => {
        const its = now[filter] ?? [];
        return { ...now, [filter]: its.includes(name) ? its.filter((each) => each !== name) : [...its, name] };
      });
    },
    clear: () => void setChosen({}),
  };
}
