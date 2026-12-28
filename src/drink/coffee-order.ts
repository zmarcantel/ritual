import type { Coffee, CoffeeNames } from "../station/coffees.ts";
import type { BrewedCoffee } from "../station/history.ts";

/** How many are the most brewed. */
const MOST = 3;

/** Whether two names are the same to a person. */
export const isSame = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const inWords = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** By roaster, and by name within a roaster. Those without a roaster come last. */
export function byRoaster(coffees: readonly Coffee[]): readonly Coffee[] {
  const compare = (a: CoffeeNames, b: CoffeeNames) =>
    Number(a.roaster === "") - Number(b.roaster === "") || inWords(a.roaster, b.roaster) || inWords(a.name, b.name);
  return [...coffees].sort(compare);
}

/** What was brewed the most, the most first. Of two that were brewed as often, the first in `coffees` comes first. */
export function mostOf(coffees: readonly Coffee[], brewed: readonly BrewedCoffee[]): readonly Coffee[] {
  const isOf = (coffee: Coffee) => (shot: BrewedCoffee) =>
    // A shot from another skin only has the names.
    shot.id === undefined
      ? isSame(shot.name, coffee.name) && isSame(shot.roaster, coffee.roaster)
      : shot.id === coffee.id;
  return coffees
    .map((coffee) => ({ coffee, times: brewed.filter(isOf(coffee)).length }))
    .filter(({ times }) => times > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, MOST)
    .map(({ coffee }) => coffee);
}
