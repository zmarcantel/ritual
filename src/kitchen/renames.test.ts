import { expect, test } from "vitest";
import type { CoffeeNames } from "../station/coffees.ts";
import { randomFrom } from "../../test/mock/faults/fault.ts";
import {
  isOfEither,
  isSameName,
  namesNow,
  NO_RENAMES,
  olderNames,
  readRenames,
  withCoffee,
  withRoaster,
  type NameMap,
  type Renames,
} from "./renames.ts";

const roasters = (...steps: readonly (readonly [string, string])[]) =>
  steps.reduce((now, [from, to]) => withRoaster(now, [], from, to), NO_RENAMES);

test("a roaster that's renamed and renamed back leaves one line, and never a circle", () => {
  const there = roasters(["Creature Coffee", "Creature Coffee Co"]);
  expect(there.roasters).toEqual({ "Creature Coffee": "Creature Coffee Co" });
  const back = withRoaster(there, [], "Creature Coffee Co", "Creature Coffee");
  expect(back.roasters).toEqual({ "Creature Coffee Co": "Creature Coffee" });
  expect(withRoaster(back, [], "Creature Coffee", "Creature Roasters").roasters).toEqual({
    "Creature Coffee Co": "Creature Roasters",
    "Creature Coffee": "Creature Roasters",
  });
});

test("a coffee's older names come along with its roaster", () => {
  const renames = withRoaster(withCoffee(NO_RENAMES, "Creature", "Freind", "Friend"), [], "Creature", "Creature Co");
  expect(renames.coffees).toEqual({ "Creature Co": { Freind: "Friend" } });
  const now = { roaster: "Creature Co", name: "Friend" };
  expect(namesNow(renames, [now], { roaster: "creature ", name: "freind" })).toEqual(now);
  expect(olderNames(renames, [now], now)).toEqual([
    { roaster: "Creature Co", name: "Freind" },
    { roaster: "Creature", name: "Friend" },
    { roaster: "Creature", name: "Freind" },
  ]);
});

test("two roasters that become one, with coffees that were renamed the other way around", () => {
  const both = withCoffee(withCoffee(NO_RENAMES, "A", "x", "y"), "B", "y", "x");
  expect(withRoaster(both, [], "A", "B")).toEqual({ roasters: { A: "B" }, coffees: { B: { y: "x" } } });
});

test("another spelling isn't another name, and the shots get it all the same", () => {
  const renames = roasters(["Novel", "novel"]);
  // Decaid only finds the older shots by the older spelling.
  expect(renames.roasters).toEqual({ Novel: "novel" });
  const current = [{ roaster: "Novel", name: "Rogue" }];
  expect(namesNow(renames, current, { roaster: "NOVEL", name: "rogue " })).toEqual(current[0]);
});

test.for([
  ["Creature, Co.", "Creature Co", true],
  ["Joe’s Café & Bar", "joes cafe and bar", true],
  ["Coffee-Lab", "Coffee Lab", true],
  ["Kaffeerösterei", "KAFFEEROSTEREI", true],
  ["!!!", "???", false],
  ["珈琲", "コーヒー", false],
  ["No. 1", "No. 2", false],
  ["Creature Coffee", "Creature Coffee Co", false],
] as const)("%s and %s: %s", ([a, b, isSame]) => {
  expect(isSameName(a, b)).toBe(isSame);
});

test("what has no name isn't renamed", () => {
  expect(roasters(["", "Novel"], ["Novel", " "])).toEqual(NO_RENAMES);
  expect(withCoffee(NO_RENAMES, "Novel", " ", "Rogue")).toEqual(NO_RENAMES);
});

test("a name that a coffee has now isn't an older one", () => {
  const renames = roasters(["Harbor", "Harbor Coffee"]);
  const current = [{ roaster: "Harbor", name: "Kieni" }];
  expect(namesNow(renames, current, { roaster: "Harbor", name: "Kieni" }).roaster).toBe("Harbor");
});

test.for([
  [{ A: "B", B: "A" }, { A: "B" }],
  [
    { A: "B", B: "C", C: "A" },
    { A: "B", C: "B" },
  ],
  [{ A: "A", "": "B", C: "", D: 5, E: null }, {}],
  [["A"], {}],
] as const)("whatever was kept is read without circles: %j", ([kept, now]) => {
  const { roasters } = readRenames({ roasters: kept });
  expect(problemsOf({ roasters, coffees: {} })).toEqual([]);
  expect(roasters).toEqual(now);
});

/** What's wrong with it: nothing, if every line ends at once at a name that isn't an older one. */
function problemsOf({ roasters, coffees }: Renames): readonly string[] {
  const owners = Object.keys(coffees);
  return [
    ...problemsIn(roasters),
    ...owners.flatMap((owner) => problemsIn(coffees[owner]!)),
    ...owners.filter((owner) => Object.keys(coffees[owner]!).length === 0).map((owner) => `${owner} is empty`),
    ...owners
      .filter((owner, at) => owners.slice(at + 1).some((other) => isSameName(other, owner)))
      .map((owner) => `${owner} is there twice`),
    ...Object.entries(roasters)
      .filter(([old, now]) => !isSameName(old, now) && owners.some((owner) => isSameName(owner, old)))
      .map(([old]) => `${old} has coffees, but is an older name`),
  ];
}
const problemsIn = (map: NameMap): readonly string[] =>
  Object.entries(map).flatMap(([old, now]) => [
    ...(old.trim() && now.trim() && now === now.trim() && old !== now ? [] : [`${old}: ${now} says nothing`]),
    // No chain and no circle. An older spelling of either may be there, and has to say the same.
    ...Object.entries(map)
      .filter(([other, its]) => (isSameName(other, now) || isSameName(other, old)) && its !== now)
      .map(([other, its]) => `${old}: ${now}, but ${other}: ${its}`),
  ]);

// Few names, so that they come back all the time. Some are only spelled otherwise, and some mean something to JavaScript.
const ROASTERS = [
  "Creature Coffee",
  "Creature Coffee Co",
  "creature coffee",
  "Creature, Coffee",
  "Creature Coffee, Co.",
  "Novel",
  "Onyx",
  "__proto__",
  "constructor",
];
const NAMES = ["Friend", "Friend Blend", "FRIEND", "Friend!", "House", "toString", "__proto__"];

test.for(Array.from({ length: 100 }, (_, seed) => seed))("renames at random, %i", (seed) => {
  const random = randomFrom(seed);
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)]!;
  // The coffees as somebody sees them, and for each the shots that were made with it, under the names of that day.
  let coffees = [0, 1, 2, 3].map((id) => ({ id, roaster: `Roaster ${id}`, name: `Coffee ${id}` }));
  const shots: { readonly id: number; readonly names: CoffeeNames }[] = [];
  let renames = NO_RENAMES;
  for (let step = 0; step < 30; step++) {
    for (const { id, roaster, name } of coffees) shots.push({ id, names: { roaster, name } });
    const one = pick(coffees);
    const [roaster, name] = [pick(ROASTERS), pick(NAMES)];
    const isRoaster = random() < 0.5;
    const next = coffees.map((each) => {
      if (isRoaster) return isOfEither(one.roaster, roaster)(each) ? { ...each, roaster } : each;
      return each.id === one.id ? { ...each, name } : each;
    });
    // What nobody could tell apart by the names of a shot: a name that two coffees of one roaster have had, or a roaster that was two.
    const past = [...next.map(({ id, ...names }) => ({ id, names })), ...shots];
    const roasterOf = (id: number) => next.find((each) => each.id === id)!.roaster;
    const isUnclear = past.some((a, at) =>
      past.slice(at + 1).some((b) => {
        if (a.id === b.id) return false;
        return isSameName(roasterOf(a.id), roasterOf(b.id))
          ? isSameName(a.names.name, b.names.name)
          : isSameName(a.names.roaster, b.names.roaster);
      }),
    );
    if (isUnclear) continue;
    renames = isRoaster
      ? withRoaster(renames, coffees, one.roaster, roaster)
      : withCoffee(renames, one.roaster, one.name, name);
    coffees = next;
    expect(problemsOf(renames)).toEqual([]);
    // Kept and read again, it's the same.
    expect(readRenames(JSON.parse(JSON.stringify(renames)) as Renames as never)).toEqual(renames);
    for (const shot of shots) {
      const now = coffees.find(({ id }) => id === shot.id)!;
      const found = namesNow(renames, coffees, shot.names);
      expect(found).toEqual({ roaster: now.roaster, name: now.name });
      // Decaid is asked for the names that the shot has.
      expect([found, ...olderNames(renames, coffees, found)]).toContainEqual(shot.names);
      // Once more changes nothing.
      expect(namesNow(renames, coffees, found)).toEqual(found);
    }
  }
});
