import { expect, test } from "vitest";
import { LOOKS } from "../../test/bag-looks.ts";
import { readLook } from "./bag-look.ts";

const { sticker } = LOOKS;
const all = Object.entries(LOOKS);

test.for(all)("%s is read as it was said, and the same again after it was kept", ([, look]) => {
  const read = readLook(look);
  expect(read).toMatchObject({ shape: look.shape, color: look.color.toLowerCase() });
  expect([read!.areas.length, read!.art.length]).toEqual([look.areas.length, look.art.length]);
  expect([read!.label?.shape, read!.brand?.text, read!.name?.text]).toEqual([
    look.label?.shape,
    look.brand.text,
    look.name.text,
  ]);
  expect(readLook(JSON.parse(JSON.stringify(read)))).toEqual(read);
});

test.for([
  undefined,
  null,
  [],
  "a bag",
  {},
  { ...sticker, shape: "jar" },
  { ...sticker, shape: "toString" },
  { ...sticker, color: "teal" },
  { ...sticker, color: "url(#a)" },
  { ...sticker, color: "#1a9db0;" },
])("without a shape and a color there's no picture: %j", (given) => {
  expect(readLook(given)).toBeUndefined();
});

test("what makes no sense is left out, and the rest stays", () => {
  const read = readLook({
    ...sticker,
    label: { ...sticker.label, shape: "star" },
    brand: { ...sticker.brand, width: "wide" },
    name: { ...sticker.name, lettering: "curly", text: ` ${"Long  name ".repeat(30)}` },
    areas: [
      {
        color: "#157F90",
        points: [
          [0, 70],
          [100, 64],
        ],
      },
      "no area",
      sticker.areas[0],
    ],
    art: [
      { color: "#fff", shape: "ellipse", left: 1, top: 1, width: 9, height: 9 },
      { ...sticker.art[0], points: [[1, 2], [3], [4, 5]] },
    ],
  })!;
  expect(read).toMatchObject({ label: undefined, brand: undefined, art: [], name: { lettering: "plain" } });
  expect(read.areas).toHaveLength(1);
  expect(read.name!.text).toBe("Long name Long name Long name Long name");
});

test("nothing is outside of the front, and there's never too much", () => {
  const far = { color: "#123456", shape: "ellipse", left: -500, top: 90, width: 1e9, height: 50 };
  const read = readLook({
    ...sticker,
    art: Array.from({ length: 500 }, () => far),
    areas: [
      {
        color: "#123456",
        points: [
          [-9, 1e9],
          [NaN, 2],
          [3, 4],
        ],
      },
    ],
  })!;
  expect(read.art).toHaveLength(10);
  expect(read.art[0]).toEqual({ color: "#123456", shape: "ellipse", left: 0, top: 90, width: 100, height: 10 });
  expect(read.areas).toEqual([]);
});
