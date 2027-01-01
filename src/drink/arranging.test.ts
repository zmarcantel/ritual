import { expect, test } from "vitest";
import type { Coffee, CoffeeId } from "../station/coffees.ts";
import { NOT_RATED, type CountedShot, type StarCount } from "../station/history.ts";
import { brewedOf, choicesFor, fits, sortedBy, type Chosen, type Known } from "./arranging.ts";
import type { Naming } from "./naming.ts";

const known = (name: string, more: Partial<Coffee> = {}, about: Partial<Known> = {}): Known => ({
  coffee: {
    id: name as CoffeeId,
    name,
    roaster: "Northside",
    country: undefined,
    region: undefined,
    variety: [],
    processing: undefined,
    notes: undefined,
    bags: [],
    finished: undefined,
    look: undefined,
    ...more,
  },
  hasBag: true,
  left: undefined,
  roastedAt: undefined,
  roastLevel: undefined,
  brewed: undefined,
  ...about,
});
const brewed = (times: number, lastAt: number, stars?: number, rated = stars === undefined ? 0 : 1) => ({
  times,
  lastAt,
  stars,
  rated,
});
const HUILA = known(
  "Huila",
  { country: "Colombia", processing: "Washed" },
  { roastLevel: "Medium", left: 160, roastedAt: 5, brewed: brewed(9, 90, 3.96) },
);
const KIENI = known(
  "Kieni",
  { country: "Kenya", processing: "Washed", roaster: "Harbor" },
  { roastLevel: "light", left: 40, roastedAt: 8, brewed: brewed(4, 99, 3) },
);
const SIDRA = known(
  "Sidra",
  { country: "colombia, Ecuador", processing: "Anaerobic natural", roaster: "Harbor" },
  { roastLevel: "Light", hasBag: false, brewed: brewed(0, 0) },
);
const ALL = [HUILA, KIENI, SIDRA];
const names = (all: readonly Known[]) => all.map(({ coffee }) => coffee.name);
const left = (chosen: Chosen) => names(ALL.filter((each) => fits(each, chosen)));
const choices = (filter: Parameters<typeof choicesFor>[0], chosen: Chosen = {}, all = ALL) =>
  choicesFor(filter, all, chosen).map(({ name, count }) => `${name} ${count}`);

test("any choice of one filter will do, and a coffee needs one of each", () => {
  expect(left({})).toEqual(["Huila", "Kieni", "Sidra"]);
  expect(left({ roast: ["Light"] })).toEqual(["Kieni", "Sidra"]);
  expect(left({ roast: ["Light", "Medium"], process: ["Washed"] })).toEqual(["Huila", "Kieni"]);
  expect(left({ roast: ["Light"], stock: ["No open bag"] })).toEqual(["Sidra"]);
  // A blend is from both.
  expect(left({ country: ["Colombia"] })).toEqual(["Huila", "Sidra"]);
  expect(left({ rating: ["4 stars and up"] })).toEqual(["Huila"]);
  expect(left({ rating: [] })).toHaveLength(3);
});

test("each choice says how many it leaves with the other filters", () => {
  expect(choices("roast")).toEqual(["Light 2", "Medium 1"]);
  expect(choices("roast", { stock: ["Open bag"] })).toEqual(["Light 1", "Medium 1"]);
  // Its own filter doesn't count, because another choice of that adds to it.
  expect(choices("roast", { roast: ["Medium"] })).toEqual(["Light 2", "Medium 1"]);
  expect(choices("process", { roast: ["Medium"] })).toEqual(["Washed 1", "Natural 0", "Anaerobic 0"]);
  expect(choices("country")).toEqual(["Colombia 2", "Ecuador 1", "Kenya 1"]);
  expect(choices("rating")).toEqual(["4 stars and up 1", "3 stars and up 2", "Not rated 1"]);
});

test("a filter that makes no difference isn't there", () => {
  expect(choices("roaster", {}, [KIENI, SIDRA])).toEqual([]);
  expect(choices("stock", {}, [HUILA, KIENI])).toEqual([]);
  // Nobody has answered yet, or bags aren't counted.
  const unknown = ALL.map((each) => ({ ...each, brewed: undefined, hasBag: undefined }));
  expect(choices("rating", {}, unknown)).toEqual([]);
  expect(choices("stock", {}, unknown)).toEqual([]);
  // What's chosen can always be taken back.
  expect(choices("stock", { stock: ["Open bag"] }, [HUILA, KIENI])).toEqual(["Open bag 2"]);
});

test.for([
  ["name", ["Huila", "Kieni", "Sidra"]],
  ["lastBrewed", ["Kieni", "Huila", "Sidra"]],
  ["mostBrewed", ["Huila", "Kieni", "Sidra"]],
  ["bestRated", ["Huila", "Kieni", "Sidra"]],
  ["roastDate", ["Kieni", "Huila", "Sidra"]],
  ["leastLeft", ["Kieni", "Huila", "Sidra"]],
] as const)("sorted by %s, and what isn't known is last", ([sort, order]) => {
  expect(names(sortedBy(sort, ALL))).toEqual(order);
  expect(names(sortedBy(sort, [SIDRA, KIENI, HUILA]))).toEqual(order);
});

test("by roaster is how they come", () => {
  expect(sortedBy("roaster", ALL)).toEqual(ALL);
});

test("a coffee's rating is the average of the shots that were rated", () => {
  const shot = (coffee: string, madeAt: number, stars?: StarCount) =>
    ({
      coffee: { id: coffee, name: coffee, roaster: "" },
      madeAt,
      rating: { ...NOT_RATED, stars },
    }) as unknown as CountedShot;
  const naming = {
    coffeeOf: ({ id }) => (id === "gone" ? undefined : { id }),
  } as Pick<Naming, "coffeeOf"> as Naming;
  const all = brewedOf([shot("a", 1, 4), shot("a", 3, 5), shot("a", 2), shot("b", 4), shot("gone", 5, 1)], naming);
  expect(Object.fromEntries(all)).toEqual({
    a: { times: 3, lastAt: 3, stars: 4.5, rated: 2 },
    b: { times: 1, lastAt: 4, stars: undefined, rated: 0 },
  });
});
