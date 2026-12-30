import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { beforeEach, expect, test, vi } from "vitest";
import { Dial } from "./Dial.tsx";
import { pointAt } from "./ring-shape.ts";

const SIZE = 200;
const RANGE = { min: 80, max: 98, step: 0.5 };

beforeEach(() => {
  // jsdom has no layout, and nothing to capture a pointer with.
  Element.prototype.setPointerCapture = vi.fn<Element["setPointerCapture"]>();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, SIZE, SIZE));
});

function show(start: number) {
  const [value, setValue] = createSignal(start);
  render(() => (
    <Dial
      label="Temperature"
      value={value()}
      kind="temperature"
      range={RANGE}
      size={SIZE}
      was={93}
      onChange={setValue}
    />
  ));
  return value;
}
const handle = () => screen.getByRole("slider", { name: "Temperature" });
const dragTo = (part: number) => {
  const { x, y } = pointAt(SIZE, part);
  fireEvent.pointerMove(handle(), { clientX: x, clientY: y });
  flush();
};

test("its handle can be dragged, in steps", () => {
  const value = show(89);
  fireEvent.pointerDown(handle(), { pointerId: 1 });
  dragTo(0.76);
  expect(value()).toBe(93.5);
  expect(handle()).toHaveAttribute("aria-valuetext", "93.5°");
  fireEvent.pointerUp(handle());
  dragTo(0.5);
  expect(value()).toBe(93.5);
});

test("it can't slip over the opening, from one end to the other", () => {
  const value = show(98);
  fireEvent.pointerDown(handle(), { pointerId: 1 });
  dragTo(0);
  expect(value()).toBe(98);
});

test.for([
  ["ArrowUp", 93.5],
  ["ArrowLeft", 92.5],
  ["PageUp", 98],
  ["Home", 80],
  ["End", 98],
  ["a", 93],
] as const)("with a keyboard: %s", ([key, result]) => {
  const value = show(93);
  fireEvent.keyDown(handle(), { key });
  flush();
  expect(value()).toBe(result);
});

test("what was changed can be taken back", () => {
  const value = show(93);
  expect(screen.queryByText(/^was/)).toBeNull();
  fireEvent.keyDown(handle(), { key: "ArrowUp" });
  flush();
  fireEvent.click(screen.getByRole("button", { name: "Go back to 93°" }));
  flush();
  expect(value()).toBe(93);
});
