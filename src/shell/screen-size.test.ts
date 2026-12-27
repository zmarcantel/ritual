import { expect, test } from "vitest";
import { fitTo, PAGE } from "./screen-size.ts";

test("an iPad mini is what it's designed for", () => {
  expect(fitTo({ width: 1133, height: 744 })).toEqual({ type: "tablet", scale: 1, width: 1133 });
});

// The table in the guide's page on screens.
test.for([
  ["Galaxy Tab A9+", 1280, 800, 1190],
  ["Teclast M50 Mini", 1007, 602, 1245],
  ["Teclast P85 Pro", 1140, 712, 1191],
  ["Teclast P80X", 962, 602, 1189],
] as const)("a %s is filled", ([, width, height, page]) => {
  const fit = fitTo({ width, height });
  if (fit.type !== "tablet") throw new Error("It isn't taken for a tablet.");
  expect(Math.round(fit.width)).toBe(page);
  expect(fit.scale * PAGE.height).toBeCloseTo(height);
  expect(fit.scale * fit.width).toBeCloseTo(width);
});

test("a screen of another shape has space around the page, and nothing is cut off", () => {
  const square = fitTo({ width: 1024, height: 768 });
  expect(square).toMatchObject({ type: "tablet", width: PAGE.width });
  const wide = fitTo({ width: 2560, height: 1080 });
  expect(wide).toMatchObject({ type: "tablet", width: PAGE.widest });
});

test.for([
  ["a phone", 393, 852],
  ["a phone on its side", 852, 393],
  ["a tablet held upright", 744, 1133],
] as const)("%s is a companion", ([, width, height]) => {
  expect(fitTo({ width, height })).toEqual({ type: "companion" });
});
