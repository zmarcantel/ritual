import { expect, test, vi } from "vitest";
import { createTaps } from "./taps.ts";

function setUp() {
  const onTap = vi.fn<() => void>();
  const onDoubleTap = vi.fn<() => void>();
  const taps = createTaps({ onTap, onDoubleTap });
  /** A finger down, and up again. */
  const touch = (at: number, { x = 0, takes = 60, pointerId = 1 } = {}) => {
    const event = (timeStamp: number, clientX: number) =>
      ({ pointerId, clientX, clientY: 0, timeStamp }) as PointerEvent;
    taps.handlers.onPointerDown(event(at, 0));
    taps.handlers.onPointerUp(event(at + takes, x));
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
  touch(600);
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
