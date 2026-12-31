import { createMemo } from "solid-js";
import type { Suggest } from "../components/Suggesting.tsx";
import { knownWords, mostWritten, ROAST_LEVELS, type About } from "../drink/known-words.ts";
import type { Shelf } from "../drink/shelf.ts";
import { suggested } from "../drink/similar.ts";
import { isSameName } from "../kitchen/renames.ts";

/** What somebody may be typing about a coffee, from what's written on their others. */
export function createSuggests(shelf: Shelf) {
  const all = () => shelf.all ?? [];
  const roasters = createMemo(() => mostWritten(all().map(({ roaster }) => roaster)));
  const levels = createMemo(() => {
    const written = mostWritten(all().flatMap(({ bags }) => bags.map(({ roastLevel }) => roastLevel)));
    return [...ROAST_LEVELS, ...written.filter((level) => !ROAST_LEVELS.some((one) => isSameName(one, level)))];
  });
  const about =
    (what: About): Suggest =>
    (typed) =>
      suggested(typed, knownWords(all(), what), "other");
  return {
    roaster: (typed: string) => suggested(typed, roasters(), "roaster"),
    /** That roaster's, for another bag of one. */
    nameFrom:
      (roaster: string): Suggest =>
      (typed) => {
        const its = all().filter((each) => isSameName(each.roaster, roaster));
        return suggested(
          typed,
          its.map(({ name }) => name),
          "coffee",
        );
      },
    country: about("country"),
    region: about("region"),
    processing: about("processing"),
    variety: about("variety"),
    /** The five are always there, and what somebody calls it themselves comes with the first letters. */
    roastLevel: (typed: string) => (typed === "" ? ROAST_LEVELS : suggested(typed, levels(), "other")),
  };
}
