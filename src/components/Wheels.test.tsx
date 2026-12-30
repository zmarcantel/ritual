import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WheelKind } from "./wheel-parts.ts";
import { Wheels } from "./Wheels.tsx";

const ITEM = 56;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no layout, so nothing scrolls there. This goes at once, as without motion.
  Element.prototype.scrollTo = function (this: Element, to?: ScrollToOptions | number) {
    if (typeof to === "object") scroll(this, (to.top ?? 0) / ITEM);
  } as typeof Element.prototype.scrollTo;
});
afterEach(() => {
  vi.useRealTimers();
});

function scroll(wheel: Element, index: number): void {
  wheel.scrollTop = index * ITEM;
  fireEvent.scroll(wheel);
}
/** As a finger does it. */
function turn(wheel: Element, index: number): void {
  fireEvent.pointerDown(wheel);
  scroll(wheel, index);
  flush();
}

function show(kind: WheelKind, first: number, max: number) {
  const [value, setValue] = createSignal(first);
  render(() => (
    <Wheels kind={kind} label="Time" value={value()} range={{ min: 0, max, step: 15 }} onChange={setValue} />
  ));
  flush();
  const wheel = (name: string) => screen.getByRole("spinbutton", { name });
  const at = (name: string) => wheel(name).scrollTop / ITEM;
  return { value, setValue, wheel, at };
}

test("turning one changes the value at once, and leaves the other", () => {
  const { value, wheel, at } = show("duration", 150, 900);
  expect([at("Minutes"), at("Seconds")]).toEqual([2, 6]);
  turn(wheel("Minutes"), 4);
  expect(value()).toBe(270);
  expect(at("Seconds")).toBe(6);
  expect(wheel("Minutes")).toHaveAttribute("aria-valuetext", "4");
});

test("it goes no further than allowed, and shows it", () => {
  const { value, wheel, at } = show("duration", 150, 900);
  turn(wheel("Minutes"), 15);
  expect(value()).toBe(900);
  expect(at("Seconds")).toBe(0);
  vi.runAllTimers();
  // 15:30 is too much, so it turns back.
  turn(wheel("Seconds"), 6);
  expect(value()).toBe(900);
  vi.runAllTimers();
  expect(at("Seconds")).toBe(0);
});

test("a change from elsewhere turns it, such as Reset", () => {
  const { setValue, at } = show("duration", 150, 900);
  setValue(65);
  flush();
  expect([at("Minutes"), at("Seconds")]).toEqual([1, 1]);
});

test("a tap on another number goes there, and so do the arrow keys", () => {
  const { value, wheel } = show("duration", 120, 900);
  fireEvent.click(wheel("Minutes").children[5]!);
  flush();
  expect(value()).toBe(300);
  fireEvent.keyDown(wheel("Seconds"), { key: "ArrowUp" });
  flush();
  expect(value()).toBe(305);
  fireEvent.keyDown(wheel("Seconds"), { key: "End" });
  flush();
  expect(value()).toBe(355);
});
