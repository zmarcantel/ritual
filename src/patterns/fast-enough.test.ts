import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { createFastEnough, LIMIT_MS } from "./fast-enough.ts";

afterEach(() => localStorage.clear());
function check(measure: () => number) {
  const fastEnough = createFastEnough(measure);
  expect(fastEnough.isFast).toBeUndefined();
  fastEnough.check();
  flush();
  return fastEnough.isFast;
}

test("only a tablet that draws them easily gets patterns", () => {
  expect(check(() => 2)).toBe(true);
  localStorage.clear();
  expect(check(() => LIMIT_MS + 0.1)).toBe(false);
  localStorage.clear();
  expect(check(() => Infinity)).toBe(false);
});

test("it's tried once, and again with another browser", () => {
  const measure = vi.fn<() => number>(() => 2);
  check(measure);
  check(measure);
  expect(measure).toHaveBeenCalledOnce();
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("a newer one");
  check(measure);
  expect(measure).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});
