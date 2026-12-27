import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { REPEAT_AFTER_MS, REPEAT_EVERY_MS } from "./hold.ts";
import { Stepper } from "./Stepper.tsx";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function show() {
  const [value, setValue] = createSignal(18);
  const { unmount } = render(() => (
    <Stepper
      label="Dose"
      value={value()}
      unit="g"
      range={{ min: 5, max: 20, step: 1 }}
      onChange={setValue}
      showsValue
    />
  ));
  return { value, unmount };
}
const more = () => screen.getByRole("button", { name: "More dose" });
const pass = (ms: number) => {
  vi.advanceTimersByTime(ms);
  flush();
};

test("it acts on touch, once for each tap", () => {
  const { value } = show();
  fireEvent.pointerDown(more());
  flush();
  expect(value()).toBe(19);
  fireEvent.pointerUp(more());
  // The click that a browser sends after a tap.
  fireEvent.click(more(), { detail: 1 });
  pass(REPEAT_AFTER_MS * 2);
  expect(value()).toBe(19);
  expect(screen.getByText("19g")).toBeVisible();
});

test("held, it repeats, up to the end", () => {
  const { value } = show();
  fireEvent.pointerDown(screen.getByRole("button", { name: "Less dose" }));
  flush();
  pass(REPEAT_AFTER_MS);
  expect(value()).toBe(16);
  pass(REPEAT_EVERY_MS);
  expect(value()).toBe(15);
  for (let i = 0; i < 100; i++) pass(REPEAT_EVERY_MS);
  expect(value()).toBe(5);
});

test("it stops when the finger slides off, and when it's taken away", () => {
  const { value, unmount } = show();
  fireEvent.pointerDown(more());
  fireEvent.pointerLeave(more());
  pass(REPEAT_AFTER_MS * 2);
  expect(value()).toBe(19);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Less dose" }));
  unmount();
  pass(REPEAT_AFTER_MS * 2);
  expect(value()).toBe(18);
});

test("a keyboard can press it", () => {
  const { value } = show();
  fireEvent.click(more(), { detail: 0 });
  flush();
  expect(value()).toBe(19);
});
