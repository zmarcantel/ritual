import { expect, test } from "vitest";
import { daysAgo, lengthOf, whatMayHelp } from "./words.ts";

test("how long ago goes by midnight, not by 24 hours", () => {
  const now = new Date(2027, 5, 15, 9).getTime();
  const on = (month: number, day: number, hour = 21) => daysAgo(new Date(2027, month, day, hour).getTime(), now);
  expect(on(5, 15, 7)).toBe("today");
  expect(on(5, 14)).toBe("yesterday");
  expect(on(5, 9)).toBe("6 days ago");
  expect(on(4, 11)).toBe("5 weeks ago");
  expect(on(2, 15)).toBe("3 months ago");
  // The tablet's clock was wrong.
  expect(on(6, 1)).toBe("today");
});

test("how long a run takes", () => {
  expect(lengthOf({ seconds: 31.6, isMeasured: true })).toBe("about 32s");
  expect(lengthOf({ seconds: 421, isMeasured: false })).toBe("at most 7min");
});

test("what may help a taste is every direction, but none that makes another worse", () => {
  expect(whatMayHelp([])).toBe("");
  expect(whatMayHelp(["sour"])).toBe("Finer, hotter, or more yield can help.");
  expect(whatMayHelp(["thin"])).toBe("Less yield or a bigger dose can help.");
  expect(whatMayHelp(["sour", "bitter"])).toBe("Both at once is often an uneven puck.");
  expect(whatMayHelp(["sour", "thin"])).toBe("Finer, hotter, or a bigger dose can help.");
  expect(whatMayHelp(["sour", "strong"])).toBe("Finer, hotter, more yield, or a smaller dose can help.");
  expect(whatMayHelp(["thin", "strong"])).toBe("");
});
