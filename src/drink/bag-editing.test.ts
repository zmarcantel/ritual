import { expect, test } from "vitest";
import { LOOKS } from "../../test/bag-looks.ts";
import { lightnessOf, readLook, type BagLook } from "../station/bag-look.ts";
import { changed, colorsWith, plainLook, type LabelChoice } from "./bag-editing.ts";

const look = (name: keyof typeof LOOKS): BagLook => readLook(LOOKS[name])!;
const NAMES = Object.keys(LOOKS) as (keyof typeof LOOKS)[];
const named = (name: string, own?: BagLook["color"]) => colorsWith(own).find((each) => each.name === name)!.color;

test.for(NAMES)("%s stays as it is without a change, and when what it had is chosen again", (name) => {
  const before = look(name);
  expect(changed(before, {})).toEqual(before);
  const same = {
    shape: before.shape,
    color: before.color,
    label: before.label?.shape ?? "none",
    hasArt: true,
  } as const;
  expect(changed(before, same)).toEqual(before);
});

test.for(NAMES)("whatever is chosen for %s can be kept, and its words can be read", (name) => {
  const before = look(name);
  for (const { color } of colorsWith(before.color))
    for (const label of ["none", "rectangle", "arch", "circle"] satisfies LabelChoice[])
      for (const { color: labelColor } of colorsWith(before.label?.color)) {
        const after = changed(before, { color, label, labelColor, hasArt: false });
        expect(readLook(JSON.parse(JSON.stringify(after)))).toEqual(after);
        expect(after.label?.shape ?? "none").toBe(label);
        const isPlain = after.label === undefined && color !== before.color;
        const words = isPlain ? [after.brand, after.name].filter((each) => each !== undefined) : [];
        const contrasts = words.map((each) => Math.abs(lightnessOf(each.color) - lightnessOf(color)));
        expect(Math.min(1, ...contrasts)).toBeGreaterThanOrEqual(0.35);
      }
});

test("without the illustration, nothing but the label and the words is on it", () => {
  expect(changed(look("sideways"), { hasArt: false })).toMatchObject({ areas: [], art: [], label: { shape: "arch" } });
});

test("lettering only changes its color where it couldn't be read any more", () => {
  const before = look("sideways");
  // "LANTERN" is on a dark red part, which stays. The name is on the label.
  const after = changed(before, { color: named("Cream"), labelColor: named("Cream") });
  expect(after.brand).toEqual(before.brand);
  expect(after.name?.color).toBe(named("Black"));
});

test("the bag's own color can be chosen in the place of the one that's most like it", () => {
  const own = look("sticker").color;
  expect(named("Light blue", own)).toBe(own);
  expect(colorsWith(own)).toHaveLength(colorsWith(undefined).length);
});

test("a coffee without a picture starts with a plain bag that has its names on it", () => {
  const plain = plainLook({ roaster: "Harbor Coffee Co", name: "Kieni" });
  expect(plain).toMatchObject({ brand: { text: "HARBOR" }, name: { text: "Kieni" }, label: { shape: "rectangle" } });
  expect(readLook(JSON.parse(JSON.stringify(plain)))).toEqual(plain);
});
