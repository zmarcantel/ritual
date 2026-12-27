import { expect, test } from "vitest";
import { liveNumber, written } from "./quantity.ts";

test("something that was set has its unit, and no decimal that says nothing", () => {
  expect(written({ value: 18, unit: "g" })).toBe("18g");
  expect(written({ value: 18.1, unit: "g" })).toBe("18.1g");
  expect(written({ value: 93, unit: "°" })).toBe("93°");
  expect(written({ value: 2.4, unit: "none" })).toBe("2.4");
});

test("something that's measured keeps its decimal", () => {
  expect(liveNumber(18)).toBe("18.0");
  expect(liveNumber(-312)).toBe("−312.0");
  expect(liveNumber(-0.04)).toBe("0.0");
  expect(liveNumber(31.6, 0)).toBe("32");
});
