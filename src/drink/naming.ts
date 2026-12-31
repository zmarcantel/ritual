import { createMemo } from "solid-js";
import { isSameName, namesNow, olderNames } from "../kitchen/renames.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import type { Coffee, CoffeeNames } from "../station/coffees.ts";
import type { CoffeeAsked } from "../station/earlier.ts";
import type { BrewedCoffee } from "../station/history.ts";
import type { Station } from "../station/station.ts";

/** What the coffees of shots are called now. The guide's page on coffee says why shots don't have that themselves. */
export interface Naming {
  /** Also of one that nobody has any more. */
  readonly now: (brewed: BrewedCoffee) => CoffeeNames;
  /** `undefined` if it was removed. */
  readonly coffeeOf: (brewed: BrewedCoffee) => Coffee | undefined;
  /** To ask for its shots, whatever it was called when they were made. */
  readonly asked: (coffee: Coffee) => CoffeeAsked;
}

export function createNaming({ coffees }: Station, { renames }: Kitchen): Naming {
  const known = createMemo(() => [...(coffees.all ?? []), ...coffees.removed]);
  /** There are thousands of shots, and only a few names. It's empty again whenever a name has changed. */
  const found = createMemo(() => ({ all: known(), map: renames.now, names: new Map<string, CoffeeNames>() }));
  function now(brewed: BrewedCoffee): CoffeeNames {
    const { all, map, names } = found();
    const { roaster, name } = all.find(({ id }) => id === brewed.id) ?? brewed;
    const key = JSON.stringify([roaster, name]);
    const its = names.get(key) ?? namesNow(map, all, { roaster, name });
    names.set(key, its);
    return its;
  }
  return {
    now,
    coffeeOf(brewed) {
      if (brewed.id !== undefined) return coffees.all?.find(({ id }) => id === brewed.id);
      const names = now(brewed);
      return coffees.all?.find((each) => isSameName(each.name, names.name) && isSameName(each.roaster, names.roaster));
    },
    asked: ({ id, roaster, name }) => ({
      id,
      roaster,
      name,
      older: olderNames(renames.now, known(), { roaster, name }),
    }),
  };
}

export const withNamesNow = <Shot extends { readonly coffee: BrewedCoffee | undefined }>(
  shots: readonly Shot[],
  { now }: Naming,
): readonly Shot[] =>
  shots.map((shot) => (shot.coffee ? { ...shot, coffee: { id: shot.coffee.id, ...now(shot.coffee) } } : shot));
