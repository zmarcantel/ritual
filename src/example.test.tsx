// An example of a component test that controls time. Delete it once real components have tests like it.

import { render, screen } from "@solidjs/testing-library";
import { createSignal, flush, onSettled } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

function Stopwatch() {
  const [seconds, setSeconds] = createSignal(0);
  onSettled(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  });
  return <p role="timer">{seconds()} s</p>;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test("counts seconds without waiting for them", () => {
  render(() => <Stopwatch />);
  expect(screen.getByRole("timer")).toHaveTextContent("0 s");

  vi.advanceTimersByTime(30_000);
  // Solid batches updates and applies them a moment later. flush() applies them now.
  flush();

  expect(screen.getByRole("timer")).toHaveTextContent("30 s");
});

test("stops its timer when it leaves the screen", () => {
  const { unmount } = render(() => <Stopwatch />);
  flush();
  expect(vi.getTimerCount()).toBe(1);

  unmount();

  expect(vi.getTimerCount()).toBe(0);
});
