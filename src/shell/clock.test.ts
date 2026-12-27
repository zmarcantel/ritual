import { renderHook } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { createClock, timeOfDay } from "./clock.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function peopleWrite(hour12: boolean) {
  const options = new Intl.DateTimeFormat().resolvedOptions();
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ ...options, hour12 });
}

test("with 12 hours or 24, as people here write it", () => {
  const evening = new Date(2026, 0, 1, 19, 5);
  peopleWrite(true);
  expect(timeOfDay(evening)).toBe("7:05");
  expect(timeOfDay(new Date(2026, 0, 1, 0, 5))).toBe("12:05");
  peopleWrite(false);
  expect(timeOfDay(evening)).toBe("19:05");
});

test("it changes when the minute does", () => {
  vi.useFakeTimers({ now: new Date(2026, 0, 1, 7, 42, 50) });
  const { result } = renderHook(createClock);
  vi.advanceTimersByTime(9_999);
  flush();
  expect(result()).toBe("7:42");
  vi.advanceTimersByTime(1);
  flush();
  expect(result()).toBe("7:43");
});
