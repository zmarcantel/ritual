import { expect, test } from "vitest";
import { MADE_UP } from "./made-up.ts";
import { toGray, type Rgb } from "./pattern.ts";
import { PATTERN_NAMES, PATTERNS } from "./patterns.ts";

/** Writes down where it draws, and in what colors. */
function draw(name: (typeof PATTERN_NAMES)[number], shots: number, seconds: number, tint = (color: Rgb) => color) {
  const places: number[] = [];
  const colors: string[] = [];
  let strokes = 0;
  const place = (...at: number[]) => void places.push(...at);
  const canvas = {
    beginPath() {},
    moveTo: place,
    lineTo: place,
    quadraticCurveTo: place,
    fill() {},
    stroke() {
      strokes++;
    },
    createLinearGradient: (...at: number[]) => {
      place(...at);
      return { addColorStop: (stop: number, color: string) => void (places.push(stop), colors.push(color)) };
    },
  };
  const curves = Array.from({ length: shots }, (_, index) => MADE_UP[index % MADE_UP.length]!);
  const frame = PATTERNS[name].prepare(curves, tint);
  frame({ canvas: canvas as unknown as CanvasRenderingContext2D, width: 1133, hairline: 0.5, seconds });
  return { places, colors, strokes };
}

test.for(PATTERN_NAMES)("%s can be drawn from any number of shots, all night long", (name) => {
  for (const shots of [1, 2, 3, 12, 28, 40]) {
    for (const seconds of [0, 0.5, 1_000, 86_400 * 2]) {
      const { places, colors } = draw(name, shots, seconds);
      expect(places.every(Number.isFinite)).toBe(true);
      expect(colors.filter((color) => !/^rgba\(\d+,\d+,\d+,[01]\.\d{3}\)$/.test(color))).toEqual([]);
    }
  }
});

test("Breath has a thread for each shot, and never a copy", () => {
  expect([1, 2, 12].map((shots) => draw("breath", shots, 100).strokes)).toEqual([1, 2, 12]);
  // With many, every third is left out.
  expect(draw("breath", 40, 100).strokes).toBeLessThan(30);
});

test.for(PATTERN_NAMES)("%s has no color in black and white", (name) => {
  for (const color of draw(name, 12, 500, toGray).colors) {
    const [red, green, blue] = color.match(/\d+/g)!;
    expect([green, blue]).toEqual([red, red]);
  }
});
