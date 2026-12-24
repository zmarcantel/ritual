// @vitest-environment node

import { expect, test, vi } from "vitest";
import { TICK, VirtualClock } from "./clock.ts";
import { millis, seconds } from "./units.ts";

test("ticks at a steady rate, however far it's moved at once", () => {
  const ticks: number[] = [];
  const clock = new VirtualClock((now) => ticks.push(now));

  clock.advance(millis(150));
  clock.advance(millis(149));
  expect(ticks).toEqual([100, 200]);

  clock.advance(millis(1));
  expect(ticks).toEqual([100, 200, 300]);
  expect(clock.now).toBe(300);
});

test("runs timers and ticks in the order they're due", () => {
  const events: string[] = [];
  const clock = new VirtualClock((now) => events.push(`tick ${now}`));
  clock.after(millis(150), () => {
    events.push(`second ${clock.now}`);
    clock.after(millis(20), () => events.push(`set by a timer ${clock.now}`));
  });
  clock.after(millis(50), () => events.push(`first ${clock.now}`));
  clock.after(millis(200), () => events.push(`with a tick ${clock.now}`));
  clock.after(millis(200), () => events.push(`set after that one ${clock.now}`));

  clock.advance(millis(200));

  expect(events).toEqual([
    "first 50",
    "tick 100",
    "second 150",
    "set by a timer 170",
    "with a tick 200",
    "set after that one 200",
    "tick 200",
  ]);
});

test("doesn't lose a tick to rounding", () => {
  const ticks: number[] = [];
  const clock = new VirtualClock((now) => ticks.push(now));
  // 8.03 * 1000 is 8029.999999999999.
  clock.advance(seconds(8.03));
  clock.advance(millis(70));
  expect(ticks.at(-1)).toBe(8_100);
});

test("never goes back", () => {
  const clock = new VirtualClock(() => {});
  for (const wrong of [millis(-1), millis(NaN)]) {
    expect(() => clock.after(wrong, () => {})).toThrow(RangeError);
    expect(() => clock.advance(wrong)).toThrow(RangeError);
  }
});

test("gives the same timestamps every time", () => {
  const clock = new VirtualClock(() => {});
  clock.advance(seconds(1.5));
  expect(clock.timestamp).toBe("2026-01-01T08:00:01.500Z");
});

test("can move by itself, faster than real time, until it's stopped", () => {
  vi.useFakeTimers();
  try {
    const clock = new VirtualClock(() => {});
    const stop = clock.run(10, () => {});
    vi.advanceTimersByTime(1_000);
    expect(clock.now).toBeCloseTo(10_000);
    stop();
    vi.advanceTimersByTime(1_000);
    expect(clock.now).toBeCloseTo(10_000);
  } finally {
    vi.useRealTimers();
  }
});

test("goes one tick at a time when it moves by itself, even when it's behind", async () => {
  // It starts at 0, and from then on it's always far behind.
  const realTime = vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValue(1_000_000);
  const { promise: finished, resolve } = Promise.withResolvers<void>();
  const events: string[] = [];
  const clock = new VirtualClock((now) => {
    events.push(`tick ${now}`);
    setImmediate(() => {
      events.push("something else");
      if (now === 300) resolve();
    });
    if (now === 300) stop();
  });
  const stop = clock.run(1, () => {});
  await finished;
  realTime.mockRestore();
  expect(events).toEqual(["tick 100", "something else", "tick 200", "something else", "tick 300", "something else"]);
});

test("stops when something goes wrong", () => {
  vi.useFakeTimers();
  try {
    const onError = vi.fn<(error: unknown) => void>();
    const clock = new VirtualClock(() => {
      throw new Error("broken");
    });
    clock.run(1, onError);
    vi.advanceTimersByTime(TICK * 5);
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error("broken"));
  } finally {
    vi.useRealTimers();
  }
});
