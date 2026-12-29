// What somebody turned for this drink. It lies on top of what's saved and never changes it. The guide's page on saving says why.

import { createMemo, createSignal, untrack } from "solid-js";
import { settingsOf, type AddedWater, type DrinkKind, type DrinkSettings } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMilk, type Milk } from "../kitchen/milks.ts";
import type { Grams } from "../kitchen/units.ts";

/** Of the drink itself, so another drink has nothing to do with it. */
interface OfDrink {
  readonly milk?: Grams;
  readonly water?: Partial<AddedWater>;
  /** In g for each g of milk, as it's kept. */
  readonly chocolate?: number;
}
/** Of its milk, so another milk has nothing to do with it. */
interface OfMilk {
  /** Of the steam's time, in seconds for each gram. */
  readonly rate?: number;
  /** Whether that time is only for this drink, if that's different from what's saved. */
  readonly isOwnTime?: boolean;
  readonly flow?: number;
  readonly temperature?: number;
}

export interface Turned {
  readonly drink: OfDrink;
  readonly milk: OfMilk;
  /** As `leastMilk` is kept, which is for a milk of the usual density. */
  readonly leastMilk: Grams | undefined;
  /** What this drink takes: what's saved, with what was turned on top. */
  readonly settings: DrinkSettings;
  /** The milk that's in it, likewise. */
  readonly milkUsed: Milk;
  turnDrink(part: OfDrink): void;
  turnMilk(part: OfMilk): void;
  turnLeast(leastMilk: Grams): void;
  /** For another drink. */
  forget(): void;
}

const NOTHING: OfDrink & OfMilk = {};

export function createTurned({ drinks, milks }: Kitchen, kind: () => DrinkKind): Turned {
  const [ofDrink, setOfDrink] = createSignal<{ readonly kind: DrinkKind; readonly part: OfDrink }>();
  const [ofMilk, setOfMilk] = createSignal<{ readonly id: string; readonly kind: DrinkKind; readonly part: OfMilk }>();
  // Up to date at once, because Solid applies a change a moment later.
  let latestMilk: ReturnType<typeof ofMilk>;
  const [leastMilk, setLeastMilk] = createSignal<Grams>();
  const savedMilk = createMemo(() => chosenMilk(milks.now));
  const drink = createMemo((): OfDrink => {
    const now = ofDrink();
    return now?.kind === kind() ? now.part : NOTHING;
  });
  const milk = createMemo((): OfMilk => {
    const now = ofMilk();
    const { id } = savedMilk();
    if (now?.id !== id) return NOTHING;
    // Another drink shares the time, unless either of them has its own.
    const { rate: _, isOwnTime, ...steam } = now.part;
    const isShared = !isOwnTime && settingsOf(drinks.now, kind()).ownTimes[id] === undefined;
    return now.kind === kind() || isShared ? now.part : steam;
  });
  const settings = createMemo((): DrinkSettings => {
    const saved = settingsOf(drinks.now, kind());
    const { milk = saved.milk, water } = drink();
    return { ...saved, milk, water: { ...saved.water, ...water } };
  });
  const milkUsed = createMemo((): Milk => {
    const saved = savedMilk();
    const { flow = saved.flow, temperature = saved.temperature } = milk();
    return { ...saved, flow, temperature };
  });
  return {
    get drink() {
      return drink();
    },
    get milk() {
      return milk();
    },
    get leastMilk() {
      return leastMilk();
    },
    get settings() {
      return settings();
    },
    get milkUsed() {
      return milkUsed();
    },
    turnDrink({ water, ...part }) {
      const now = untrack(kind);
      setOfDrink((before) => {
        const old: OfDrink = before?.kind === now ? before.part : NOTHING;
        return { kind: now, part: { ...old, ...part, ...(water ? { water: { ...old.water, ...water } } : {}) } };
      });
    },
    turnMilk(part) {
      const { id, now, old } = untrack(() => ({ id: savedMilk().id, now: kind(), old: milk() }));
      latestMilk = latestMilk?.id === id && latestMilk.kind === now ? latestMilk : { id, kind: now, part: old };
      latestMilk = { ...latestMilk, part: { ...latestMilk.part, ...part } };
      setOfMilk(latestMilk);
    },
    turnLeast: (least) => void setLeastMilk(least),
    forget() {
      setOfDrink(undefined);
      setOfMilk((latestMilk = undefined));
      setLeastMilk(undefined);
    },
  };
}
