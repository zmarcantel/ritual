import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { createFastEnough, LIMIT_MS } from "./fast-enough.ts";

afterEach(() => localStorage.clear());
async function check(measure: () => Promise<number>) {
  const fastEnough = createFastEnough(measure);
  expect(fastEnough.isFast).toBeUndefined();
  await fastEnough.check();
  flush();
  return fastEnough.isFast;
}

test("only a tablet that draws them easily gets patterns", async () => {
  expect(await check(async () => 2)).toBe(true);
  localStorage.clear();
  expect(await check(async () => LIMIT_MS + 0.1)).toBe(false);
  localStorage.clear();
  expect(await check(async () => Infinity)).toBe(false);
});

test("it's tried once, and again with another browser", async () => {
  const measure = vi.fn<() => Promise<number>>(async () => 2);
  await check(measure);
  await check(measure);
  expect(measure).toHaveBeenCalledOnce();
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("a newer one");
  await check(measure);
  expect(measure).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});
