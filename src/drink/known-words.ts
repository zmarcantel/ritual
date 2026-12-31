// What somebody has written about their coffees before, to suggest it again. One word for one thing also makes them easier to find.

import { folded } from "../kitchen/renames.ts";
import type { Coffee } from "../station/coffees.ts";

/** From light to dark. A bag can say it in other words. */
export const ROAST_LEVELS = ["Light", "Medium-light", "Medium", "Medium-dark", "Dark"] as const;

export type About = "country" | "region" | "processing" | "variety" | "notes";

/** Longer than that, it's a sentence and not a flavor. */
const LONGEST_WORDS = 3;

/** What was written the most often comes first. */
export function mostWritten(texts: readonly (string | undefined)[]): readonly string[] {
  const all = new Map<string, { readonly text: string; readonly times: number }>();
  for (const text of texts) {
    const key = folded(text ?? "");
    if (key === "") continue;
    const before = all.get(key);
    all.set(key, { text: before?.text ?? text!.trim(), times: (before?.times ?? 0) + 1 });
  }
  return [...all.values()].sort((a, b) => b.times - a.times || a.text.localeCompare(b.text)).map(({ text }) => text);
}

const partsOf = (text: string | undefined) =>
  (text ?? "").split(/[,;\n]/).map((part) => part.trim().replace(/\.$/, ""));

export function knownWords(coffees: readonly Coffee[], about: About): readonly string[] {
  const parts = coffees.flatMap((coffee) => (about === "variety" ? coffee.variety : partsOf(coffee[about])));
  return mostWritten(parts.filter((part) => part.split(/\s+/).length <= LONGEST_WORDS));
}
