// Which group a coffee is in, for filters. The text stays as somebody wrote it, and the group is worked out from it each time.

import { folded } from "../kitchen/renames.ts";
import type { ROAST_LEVELS } from "./known-words.ts";

/** For a text that's in none of the groups, and for no text. */
export type Otherwise = "Other" | "Not set";
export type Roast = (typeof ROAST_LEVELS)[number] | Otherwise;
export const PROCESSES = ["Washed", "Natural", "Honey", "Anaerobic"] as const;
export type Process = (typeof PROCESSES)[number] | Otherwise;

const ROAST_WORDS = {
  light: ["light", "blonde", "blond", "nordic", "cinnamon"],
  medium: ["medium", "city"],
  dark: ["dark", "french", "italian", "vienna"],
} as const satisfies Record<string, readonly string[]>;

/** Two of them are between the two: "Light to medium". */
export function roastOf(text: string | undefined): Roast {
  const words = folded(text ?? "").split(" ");
  if (words.join("") === "") return "Not set";
  const has = (known: readonly string[]) => known.some((word) => words.includes(word));
  const [light, medium, dark] = [has(ROAST_WORDS.light), has(ROAST_WORDS.medium), has(ROAST_WORDS.dark)];
  if (light && dark) return "Other";
  // A full city is darker than a city.
  if (medium) return light ? "Medium-light" : dark || words.includes("full") ? "Medium-dark" : "Medium";
  return light ? "Light" : dark ? "Dark" : "Other";
}

/** The first that fits takes its words out, so that a pulped natural isn't a natural, and a semi-washed isn't washed. */
const PROCESS_WORDS: readonly (readonly [RegExp, Process])[] = [
  [/\b(honey|pulped natural)\b/g, "Honey"],
  [/\b(semi washed|wet hulled|giling basah)\b/g, "Other"],
  [/\b(anaerobic|anaerobico|carbonic|maceration|co ?ferment(ed)?)\b/g, "Anaerobic"],
  [/\b(washed|wet process(ed)?|lavado)\b/g, "Washed"],
  [/\b(natural|dry process(ed)?|sun ?dried)\b/g, "Natural"],
];

/** An anaerobic natural is in both. */
export function processesOf(text: string | undefined): readonly Process[] {
  let left = folded(text ?? "");
  if (left === "") return ["Not set"];
  const found = PROCESS_WORDS.flatMap(([words, process]) => {
    const before = left;
    left = left.replace(words, " ");
    return left === before ? [] : [process];
  });
  return found.length > 0 ? found : ["Other"];
}
