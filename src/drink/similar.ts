// Whether a name that somebody typed, or that's on a bag, could be one that's there already. It only decides whether Ritual asks.

import { folded, isSameName } from "../kitchen/renames.ts";

/** What one person writes and another leaves out. */
const SAYS_LITTLE = {
  roaster: [
    "and",
    "the",
    "co",
    "company",
    "inc",
    "llc",
    "ltd",
    "coffee",
    "coffees",
    "cafe",
    "roaster",
    "roasters",
    "roastery",
    "roasting",
  ],
  /** Such as a country. */
  other: [],
  coffee: ["and", "the", "coffee", "blend", "espresso", "filter", "roast"],
} as const satisfies Record<string, readonly string[]>;
export type Named = keyof typeof SAYS_LITTLE;

function essence(name: string, what: Named): string {
  const all = folded(name).split(" ");
  const little: readonly string[] = SAYS_LITTLE[what];
  // "The Coffee Roasters" is nothing else.
  return all.filter((word) => !little.includes(word)).join(" ") || all.join(" ");
}

/** Shorter ones are too often another word: "Kona" and "Kena". */
const LONG_ENOUGH = 5;
const digits = (text: string) => text.replace(/\D+/g, " ").trim();

/** One letter too many, missing or wrong, or two the wrong way around. */
function isTypo(a: string, b: string, shortest = LONG_ENOUGH): boolean {
  if (Math.min(a.length, b.length) < shortest || digits(a) !== digits(b)) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [left, right] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  return (
    (left.length <= 1 && right.length <= 1) ||
    (left.length === 2 && right.length === 2 && left[0] === right[1] && left[1] === right[0])
  );
}

/** Also true for the same name. */
export function isSimilar(a: string, b: string, what: Named): boolean {
  if (isSameName(a, b)) return true;
  const [left, right] = [essence(a, what), essence(b, what)];
  return left === right || isTypo(left, right);
}

/** A name as a bag has it in large letters: "Perc" of "Perc Coffee Roasters". */
export function shortened(name: string, what: Named): string {
  const little: readonly string[] = SAYS_LITTLE[what];
  const words = name.trim().split(/\s+/);
  // "&" is a word that says little too.
  return words.filter((word) => !little.includes(folded(` ${word.replace("&", "and")}`))).join(" ") || name.trim();
}

const SHORTEST_ON_BAG = 3;
/** Whether an AI meant this name by what it read. It misreads short words too, and there's nothing else that it could be. */
export function isMeant(read: string, name: string, what: Named): boolean {
  const [left, right] = [essence(read, what), essence(name, what)];
  return left === right || ` ${right} `.includes(` ${left} `) || isTypo(left, right, SHORTEST_ON_BAG);
}

const MOST_SUGGESTED = 5;

/** Which of these somebody may be typing. None once it's there. */
export function suggested(typed: string, names: readonly string[], what: Named): readonly string[] {
  const start = folded(typed);
  if (start === "" || names.some((name) => isSameName(name, typed))) return [];
  const canBe = (name: string) => ` ${folded(name)}`.includes(` ${start}`) || isSimilar(name, typed, what);
  return names.filter(canBe).slice(0, MOST_SUGGESTED);
}

/** For a list that gets shorter while somebody types: each word has to be somewhere in the text, in any order, or nearly. */
export function isFound(typed: string, text: string): boolean {
  const all = folded(text);
  const words = all.split(" ");
  return folded(typed)
    .split(" ")
    .every((word) => all.includes(word) || words.some((each) => isTypo(word, each)));
}
