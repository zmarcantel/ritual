import { expect, test } from "vitest";
import { allMugs, chosenMug, mugName, NO_MUGS, pourFor, readMugs, STANDARD_MUGS, type OwnMug } from "./mugs.ts";
import { chosenTea, clockTime, FIRST_TEAS, leafFor, NO_TEAS, readTeas, type Leaf } from "./teas.ts";
import { toMl, volumeRange, writtenVolume } from "./volume.ts";
import { milliliters } from "./units.ts";

const GRANDMAS: OwnMug = { type: "own", id: "1", shape: "teapot", name: "Grandma's", pours: milliliters(414) };

test("a mug gets four fifths of what it holds", () => {
  const poured = (unit: "oz" | "ml") => STANDARD_MUGS.map((mug) => writtenVolume(pourFor(mug, unit), unit));
  expect(poured("oz")).toEqual(["6.5oz", "8oz", "9.5oz", "13oz"]);
  expect(poured("ml")).toEqual(["190ml", "240ml", "280ml", "380ml"]);
  expect(pourFor(GRANDMAS, "oz")).toBe(414);
});

test("a mug is called by its name, or else its size", () => {
  expect(mugName(STANDARD_MUGS[0]!, "ml")).toBe("240ml");
  expect(mugName(GRANDMAS, "oz")).toBe("Grandma's");
  expect(mugName({ ...GRANDMAS, name: "" }, "oz")).toBe("14oz");
});

test("ounces go by halves, and stay within the same limits", () => {
  expect(volumeRange(milliliters(60), milliliters(700), "ml")).toEqual({ min: 60, max: 700, step: 10 });
  expect(volumeRange(milliliters(60), milliliters(700), "oz")).toEqual({ min: 2.5, max: 23.5, step: 0.5 });
});

test.each<[Leaf, number, object]>([
  ["none", 6.5, { type: "none" }],
  ["bag", 6.5, { type: "bags", count: 1 }],
  ["bag", 12, { type: "bags", count: 1 }],
  ["bag", 13, { type: "bags", count: 2 }],
  ["loose", 6.5, { type: "grams", grams: 1.9 }],
])("%s for %foz is %o", (leaf, ounces, amount) => {
  expect(leafFor({ ...FIRST_TEAS[1]!, leaf }, toMl(ounces, "oz"))).toEqual(amount);
});

test("times are written as minutes and seconds", () => {
  expect([0, 59, 120, 599.6].map(clockTime)).toEqual(["0:00", "0:59", "2:00", "10:00"]);
});

test("what was kept is read back, with whatever is missing", () => {
  const mugs = { chosen: "1", own: [GRANDMAS] };
  expect(readMugs(structuredClone(mugs))).toEqual(mugs);
  expect(chosenMug(mugs)).toEqual(GRANDMAS);
  expect(readMugs({ own: [{ id: "2", pours: 200, shape: "bucket" }, "?"] }).own).toEqual([
    { type: "own", id: "2", shape: "medium", name: "", pours: 200 },
  ]);
  expect(chosenMug({ chosen: "gone", own: [] }).id).toBe("short");
  expect(allMugs(NO_MUGS)).toHaveLength(4);

  expect(readTeas({})).toEqual(NO_TEAS);
  const sencha = { ...FIRST_TEAS[1]!, id: "9", name: "Sencha", isOwn: true };
  const teas = readTeas({ chosen: "9", all: [{ id: "green", name: "Green Tea", temperature: 75 }, sencha] });
  expect(teas.all.map(({ id }) => id)).toEqual(["green", "9", "water", "black", "herbal", "cocoa"]);
  expect(teas.all[0]).toEqual({ ...FIRST_TEAS[1]!, temperature: 75 });
  expect(chosenTea(teas)).toEqual(sencha);
});
