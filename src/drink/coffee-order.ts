import type { Coffee, CoffeeNames } from "../station/coffees.ts";

/** How many are the most brewed, and the last brewed. */
const MOST = 3;

export const inWords = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** By roaster, and by name within a roaster. Those without a roaster come last. */
export function byRoaster(coffees: readonly Coffee[]): readonly Coffee[] {
  const compare = (a: CoffeeNames, b: CoffeeNames) =>
    Number(a.roaster === "") - Number(b.roaster === "") || inWords(a.roaster, b.roaster) || inWords(a.name, b.name);
  return [...coffees].sort(compare);
}

/** What was brewed last, each once: one for each shot, the latest first. */
export function recentOf(brewed: readonly (Coffee | undefined)[]): readonly Coffee[] {
  const found = new Map(brewed.flatMap((coffee) => (coffee ? [[coffee.id, coffee] as const] : [])));
  return [...found.values()].slice(0, MOST);
}

/** What was brewed the most, the most first: one for each shot. Of two that were brewed as often, the first in `coffees` comes first. */
export function mostOf(coffees: readonly Coffee[], brewed: readonly (Coffee | undefined)[]): readonly Coffee[] {
  return coffees
    .map((coffee) => ({ coffee, times: brewed.filter((one) => one?.id === coffee.id).length }))
    .filter(({ times }) => times > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, MOST)
    .map(({ coffee }) => coffee);
}
