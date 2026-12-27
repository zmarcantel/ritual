import { expect, test } from "vitest";
import { aGrinder } from "../../test/grinders.ts";
import type { GrindKey, Grinds } from "../kitchen/shelf-notes.ts";
import type { CoffeeId } from "../station/coffees.ts";
import type { GrinderRecordId } from "../station/grinder.ts";
import { grinderUsed, guessGrind } from "./grinds.ts";

const NEW = "new" as GrindKey;
const all = (grinds: Readonly<Record<string, Readonly<Record<string, string>>>>) =>
  grinds as Readonly<Record<CoffeeId, Grinds>>;

test.for<[string, Record<string, Record<string, string>>, string | undefined]>([
  ["ten times as much, as for another coffee", { huila: { old: "2.4" }, kieni: { old: "2.2", new: "22" } }, "24"],
  [
    "the middle one, whatever a single odd coffee needs",
    {
      huila: { old: "2" },
      a: { old: "2", new: "20" },
      b: { old: "2", new: "21" },
      c: { old: "2", new: "90" },
    },
    "21",
  ],
  ["nothing without a coffee that was on both", { huila: { old: "2.4" }, kieni: { old: "2.2" } }, undefined],
  ["nothing from what isn't a number", { huila: { old: "3 o'clock" }, kieni: { old: "2.2", new: "22" } }, undefined],
  ["nothing for a coffee that was never ground", { kieni: { old: "2.2", new: "22" } }, undefined],
])("the guess is %s", ([, grinds, expected]) => {
  expect(guessGrind(all(grinds), "huila" as CoffeeId, NEW, 1)).toBe(expected);
});

test("a guess is one of the grinder's own steps", () => {
  const grinds = all({ huila: { old: "2.4" }, kieni: { old: "2.2", new: "5" } });
  expect(guessGrind(grinds, "huila" as CoffeeId, NEW, 1)).toBe("5");
  expect(guessGrind(grinds, "huila" as CoffeeId, NEW, 0.5)).toBe("5.5");
});

test("no grinder is in use until somebody chose it", () => {
  const one = aGrinder("one", "Zero");
  expect(grinderUsed([one], undefined)).toBeUndefined();
  expect(grinderUsed([one], "gone" as GrinderRecordId)).toBeUndefined();
  expect(grinderUsed([one], one.id)?.burrs.id).toBe("one");
});
