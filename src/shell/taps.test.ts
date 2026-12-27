import { expect, test, vi } from "vitest";
import { createTaps } from "./taps.ts";

function setUp() {
  const onTap = vi.fn<() => void>();
  const onDoubleTap = vi.fn<() => void>();
  const taps = createTaps({ onTap, onDoubleTap });
  /** A finger down, and up again. */
  const touch = (
    at: number,
    { x = 0, takes = 60, ends = "up" }: { x?: number; takes?: number; ends?: "up" | "canceled" | "never" } = {},
  ) => {
    const event = (timeStamp: number, clientX: number) =>
      ({ pointerId: at, isPrimary: true, clientX, clientY: 0, timeStamp }) as PointerEvent;
    taps.handlers.onPointerDown(event(at, 0));
    if (ends === "up") taps.handlers.onPointerUp(event(at + takes, x));
    if (ends === "canceled") taps.handlers.onPointerCancel(event(at + takes, x));
  };
  return { taps, touch, count: () => [onTap.mock.calls.length, onDoubleTap.mock.calls.length] };
}

test("two quick taps are a double one, and two slow ones aren't", () => {
  const { taps, touch, count } = setUp();
  touch(0);
  expect(count()).toEqual([1, 0]);
  touch(300);
  expect(count()).toEqual([1, 1]);
  expect(taps.wasDouble()).toBe(true);
  // A third isn't another double one.
  touch(650);
  expect(count()).toEqual([2, 1]);
  touch(2_000);
  expect(count()).toEqual([3, 1]);
  expect(taps.wasDouble()).toBe(false);
});

test("wiping the screen is nothing, also between two taps", () => {
  const { touch, count } = setUp();
  touch(0, { x: 40 });
  touch(150, { takes: 900 });
  expect(count()).toEqual([0, 0]);
  touch(2_000);
  touch(2_100, { x: 200 });
  touch(2_250);
  expect(count()).toEqual([2, 0]);
});

test("quick taps count even if not all of what they send arrives", () => {
  const { touch, count } = setUp();
  touch(0);
  touch(200, { ends: "canceled" });
  expect(count()).toEqual([1, 1]);
  touch(3_000);
  touch(3_150, { ends: "never" });
  touch(3_300);
  expect(count()).toEqual([2, 2]);
});

test("the browser's own double click counts, but not twice", () => {
  const { taps, touch, count } = setUp();
  touch(0);
  touch(200);
  taps.handlers.onDblClick();
  expect(count()).toEqual([1, 1]);
  touch(3_000);
  taps.handlers.onDblClick();
  expect(count()).toEqual([2, 2]);
});

test("two fingers at once are no tap", () => {
  const { taps, count } = setUp();
  const event = (pointerId: number, isPrimary: boolean) =>
    ({ pointerId, isPrimary, clientX: 0, clientY: 0, timeStamp: 0 }) as PointerEvent;
  taps.handlers.onPointerDown(event(1, true));
  taps.handlers.onPointerDown(event(2, false));
  taps.handlers.onPointerUp(event(1, true));
  taps.handlers.onPointerUp(event(2, false));
  expect(count()).toEqual([0, 0]);
});
