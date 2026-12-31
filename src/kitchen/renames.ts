// What roasters and coffees were called before. A saved shot keeps the names that it was made with, and Decaid lets nobody change them.
// So whatever shows or counts shots looks up here what those names are now, or one roaster would look like two.

import type { CoffeeNames } from "../station/coffees.ts";
import { isParts, type Parts } from "./kept.ts";

/**
 * An older name, and what it is now. What it is now is never an older name itself, so nothing goes in circles and one look is enough.
 * Each older spelling has a line of its own, because Decaid only finds the shots with exactly that one.
 */
export type NameMap = Readonly<Record<string, string>>;
export interface Renames {
  readonly roasters: NameMap;
  /** By what the roaster is called now. */
  readonly coffees: Readonly<Record<string, NameMap>>;
}
export const NO_RENAMES: Renames = { roasters: {}, coffees: {} };

/** Without what people leave out or write otherwise: "Joe's Café & Co." is "joes cafe and co". */
function fold(name: string): string {
  const plain = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const words = plain
    .replace(/&/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  // A name can be nothing but signs.
  return words || plain.trim();
}
/** The same few names are compared again and again. */
const foldedNames = new Map<string, string>();
/** What counts of a name: lowercase words with a space between them. */
export function folded(name: string): string {
  const known = foldedNames.get(name);
  if (known !== undefined) return known;
  const now = fold(name);
  foldedNames.set(name, now);
  return now;
}
/** Whether two names are the same to a person. */
export const isSameName = (a: string, b: string): boolean => a === b || folded(a) === folded(b);

const find = <T>(map: Readonly<Record<string, T>>, name: string): T | undefined =>
  Object.entries(map).find(([key]) => isSameName(key, name))?.[1];
const without = <T>(map: Readonly<Record<string, T>>, name: string): Readonly<Record<string, T>> =>
  Object.fromEntries(Object.entries(map).filter(([key]) => !isSameName(key, name)));

/** The newest rename wins: whatever was `from` or `to` is `to` now, and that isn't an older name any more. */
function renamed(map: NameMap, from: string, to: string): NameMap {
  // What has no name isn't one thing: all the shots without a roaster would get this one.
  if (!from.trim() || !to.trim()) return map;
  const isEither = (name: string) => isSameName(name, from) || isSameName(name, to);
  const lines = Object.entries(map).map(([old, now]) => [old, isEither(old) || isEither(now) ? to : now] as const);
  return Object.fromEntries([...lines, [from.trim(), to] as const].filter(([old]) => old !== to));
}

/** Two maps of what is one roaster now. Where they disagree, `first` counts. */
const joined = (first: NameMap, second: NameMap): NameMap =>
  Object.entries(second).reduce<NameMap>((all, [old, now]) => {
    const knownAs = (name: string) => find(all, name) ?? Object.values(all).find((each) => isSameName(each, name));
    const its = knownAs(old) ?? knownAs(now) ?? now;
    return old === its ? all : { ...all, [old]: its };
  }, first);

/** `current` are the coffees before the change: they can have it in several spellings, and there are shots with each. */
export const withRoaster = (renames: Renames, current: readonly CoffeeNames[], from: string, to: string): Renames =>
  [...new Set([from, ...current.filter(isOfEither(from, to)).map(({ roaster }) => roaster)])].reduce(
    (all, spelling) => withSpelling(all, spelling, to),
    renames,
  );

/** Its coffees' older names come along. */
function withSpelling(renames: Renames, from: string, to: string): Renames {
  if (!from.trim() || !to.trim()) return renames;
  const { roasters, coffees } = renames;
  const name = to.trim();
  const ofBoth = joined(find(coffees, name) ?? {}, find(coffees, from) ?? {});
  const others = without(without(coffees, from), name);
  return {
    roasters: renamed(roasters, from, name),
    coffees: Object.keys(ofBoth).length > 0 ? { ...others, [name]: ofBoth } : others,
  };
}

/** `roaster` is what it's called now. */
export function withCoffee({ roasters, coffees }: Renames, roaster: string, from: string, to: string): Renames {
  const now = renamed(find(coffees, roaster) ?? {}, from, to.trim());
  const others = without(coffees, roaster);
  return { roasters, coffees: Object.keys(now).length > 0 ? { ...others, [roaster.trim()]: now } : others };
}

/**
 * What these names are now. `current` has the names of all coffees that somebody has or had: a name that one of them has now isn't an
 * older one, even if it once was. It also has the spelling.
 */
export function namesNow(
  { roasters, coffees }: Renames,
  current: readonly CoffeeNames[],
  names: CoffeeNames,
): CoffeeNames {
  const roaster =
    current.find((each) => isSameName(each.roaster, names.roaster))?.roaster ??
    find(roasters, names.roaster) ??
    names.roaster;
  const its = current.filter((each) => isSameName(each.roaster, roaster));
  const name =
    its.find((each) => isSameName(each.name, names.name))?.name ??
    find(find(coffees, roaster) ?? {}, names.name) ??
    names.name;
  return { roaster, name };
}

/** Every other pair of names that is this coffee's now, to find its shots by. */
export function olderNames(
  renames: Renames,
  current: readonly CoffeeNames[],
  names: CoffeeNames,
): readonly CoffeeNames[] {
  const olderOf = (map: NameMap, now: string) =>
    Object.entries(map).flatMap(([old, its]) => (isSameName(its, now) ? [old] : []));
  const roasters = [names.roaster, ...olderOf(renames.roasters, names.roaster)];
  const coffees = [names.name, ...olderOf(find(renames.coffees, names.roaster) ?? {}, names.name)];
  return roasters
    .flatMap((roaster) => coffees.map((name) => ({ roaster, name })))
    .filter((older) => {
      if (older.roaster === names.roaster && older.name === names.name) return false;
      const now = namesNow(renames, current, older);
      return isSameName(now.roaster, names.roaster) && isSameName(now.name, names.name);
    });
}

/** Whatever was kept, it comes out without circles: each line is made again, one after another. */
const readMap = (kept: unknown): NameMap =>
  isParts(kept)
    ? Object.entries(kept).reduce<NameMap>(
        (all, [old, now]) =>
          typeof now === "string" && old.trim() && now.trim() ? joined(all, { [old.trim()]: now.trim() }) : all,
        {},
      )
    : {};

export function readRenames(kept: Parts): Renames {
  const roasters = readMap(kept.roasters);
  const coffees = isParts(kept.coffees) ? kept.coffees : {};
  return {
    roasters,
    coffees: Object.entries(coffees).reduce<Renames["coffees"]>((all, [roaster, map]) => {
      const now = find(roasters, roaster) ?? roaster;
      const its = joined(find(all, now) ?? {}, readMap(map));
      return Object.keys(its).length > 0 ? { ...without(all, now), [now]: its } : all;
    }, {}),
  };
}

/** Whose roaster changes when `from` becomes `to`: also those that have `to` already in another spelling, or it would be two. */
export const isOfEither =
  (from: string, to: string) =>
  (coffee: CoffeeNames): boolean =>
    coffee.roaster !== to.trim() && (isSameName(coffee.roaster, from) || isSameName(coffee.roaster, to));
