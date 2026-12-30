import { expect, test } from "vitest";
import { liveNumber, settledNumber } from "./quantity.ts";

test("something that was set has no decimal that says nothing", () => {
  expect(settledNumber(18)).toBe("18");
  expect(settledNumber(18.1)).toBe("18.1");
  expect(settledNumber(0.634, 2)).toBe("0.63");
});

test("something that's measured keeps its decimal", () => {
  expect(liveNumber(18)).toBe("18.0");
  expect(liveNumber(-312)).toBe("−312.0");
  expect(liveNumber(-0.04)).toBe("0.0");
  expect(liveNumber(31.6, 0)).toBe("32");
});
