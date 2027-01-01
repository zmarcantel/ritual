import { expect, test } from "vitest";
import { LOOKS } from "../../test/bag-looks.ts";
import { readLook, type BagLook, type Box } from "../station/bag-look.ts";
import { across, down, FRONT, linesOf, tidied } from "./bag-layout.ts";

const look = (name: keyof typeof LOOKS) => readLook(LOOKS[name])!;
const areApart = (a: Box, b: Box) =>
  a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;
const middleOf = ({ left, width }: Box) => left + width / 2;
/** Each letter is half as wide as it's high. */
const measure = (text: string) => text.length / 2;

test("what's nearly in the middle is in the middle", () => {
  const { brand, name } = tidied(look("script"));
  expect([middleOf(brand!), middleOf(name!)]).toEqual([50, 50]);
  // The sticker is at the left for a reason.
  expect(middleOf(tidied(look("sticker")).label!)).toBeLessThan(35);
});

test("a round sticker is round, and its name is in its middle", () => {
  const { label, name } = tidied(look("sticker"));
  expect(label!.width * FRONT.width).toBeCloseTo(label!.height * FRONT.height);
  expect(middleOf(name!)).toBeCloseTo(middleOf(label!));
  expect(name!.width).toBeLessThan(label!.width);
});

test("lettering up the side has nothing beside it", () => {
  const { brand, label, name } = tidied(look("sideways"));
  expect(label!.left).toBeGreaterThan(brand!.left + brand!.width);
  expect(name!.left).toBeGreaterThan(label!.left);
});

/** The same numbers each time, so that a failure can be looked at. */
function* numbers(seed: number): Generator<number, never> {
  let state = seed;
  while (true) {
    state = (state * 48_271) % 2_147_483_647;
    yield state / 2_147_483_647;
  }
}
test("words are never on top of each other, wherever an AI says that they are", () => {
  const next = numbers(7);
  const percent = () => next.next().value * 100;
  const box = () => ({ color: "#123456", left: percent(), top: percent(), width: percent(), height: percent() });
  const wrong: BagLook[] = [];
  let count = 0;
  for (let index = 0; index < 3_000; index++) {
    const given = readLook({
      shape: "bag",
      color: "#ffffff",
      label: index % 3 === 0 ? null : { ...box(), shape: ["arch", "circle", "rectangle"][index % 4] },
      brand: { ...box(), text: "Harbor", direction: index % 2 === 0 ? "up" : "across" },
      name: { ...box(), text: "Kieni" },
    })!;
    const { brand, name, label } = tidied(given);
    const inFront = [brand, name, label].every(
      (each) =>
        !each ||
        (each.left >= 0 && each.top >= 0 && each.left + each.width <= 100.01 && each.top + each.height <= 100.01),
    );
    if (brand && name) count++;
    if (!inFront || (brand && name && !areApart(brand, name))) wrong.push(given);
    if (brand?.direction === "up" && label && !areApart(brand, label)) wrong.push(given);
  }
  expect(wrong).toEqual([]);
  expect(count).toBeGreaterThan(2_000);
});

test("a name is as large as its place, on two lines if that's larger", () => {
  const { name } = tidied(readLook({ ...LOOKS.sideways, name: { ...LOOKS.sideways.name, top: 50, height: 24 } })!);
  const lines = linesOf(name!, "LAS FLORES", false, measure);
  expect(lines.map(({ text }) => text)).toEqual(["LAS", "FLORES"]);
  const width = (name!.width * FRONT.width) / 100;
  for (const { text, size, x } of lines) {
    expect(measure(text) * size).toBeLessThanOrEqual(width + 0.01);
    expect(x).toBeCloseTo(across(middleOf(name!)));
  }
  const [long] = linesOf(name!, "A name that's far longer than it was on the bag", false, measure);
  expect(long!.size).toBeLessThan(lines[0]!.size);
  expect(lines[0]!.y).toBeLessThan(lines[1]!.y);
  expect(lines[1]!.y).toBeLessThan(down(name!.top + name!.height) + 0.5);
});
