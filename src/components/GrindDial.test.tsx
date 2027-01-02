import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { beforeEach, expect, test, vi } from "vitest";
import { GrindDial } from "./GrindDial.tsx";
import { NOTCH } from "./grind-scale.ts";

const WIDTH = 400;
beforeEach(() => {
  Object.assign(Element.prototype, { setPointerCapture: () => {} });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, WIDTH, 76));
});

function open(first: string | undefined, step = 0.1, was?: string) {
  const [value, setValue] = createSignal(first);
  render(() => (
    <GrindDial value={value()} range={{ min: 0, max: 999, step }} was={was} width={WIDTH} onChange={setValue}>
      <span>Niche Zero</span>
    </GrindDial>
  ));
  flush();
  const scale = screen.getByRole("slider", { name: "Grinder's dial" });
  const touch = (type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel", clientX: number) => {
    fireEvent[type](scale, { clientX, pointerId: 1, button: 0 });
    flush();
  };
  const tap = (x: number) => (touch("pointerDown", x), touch("pointerUp", x));
  return { value, setValue, scale, touch, tap };
}

test("a tap anywhere at one side turns it by one notch, and one at the mark does nothing", () => {
  const { value, tap } = open("2.4");
  tap(330);
  expect(value()).toBe("2.5");
  tap(20);
  tap(150);
  expect(value()).toBe("2.3");
  tap(WIDTH / 2 + 5);
  expect(value()).toBe("2.3");
});

test("dragging it to the left turns it up, by a notch of the grinder's own", () => {
  const { value, touch } = open("43", 1);
  touch("pointerDown", 200);
  touch("pointerMove", 190);
  touch("pointerMove", 190 - 3 * NOTCH);
  expect(value()).toBe("46");
  touch("pointerMove", 190 + 2 * NOTCH);
  touch("pointerUp", 190 + 2 * NOTCH);
  expect(value()).toBe("41");
});

test("it doesn't go below 0", () => {
  const { value, touch, tap } = open("0.1");
  tap(20);
  tap(20);
  expect(value()).toBe("0");
  touch("pointerDown", 200);
  touch("pointerMove", 210);
  touch("pointerMove", 390);
  touch("pointerUp", 390);
  expect(value()).toBe("0");
});

test("without a grind it says so, and a keyboard can turn it", () => {
  const { value, scale } = open(undefined);
  expect(scale).toHaveAttribute("aria-valuetext", "Not set");
  fireEvent.keyDown(scale, { key: "ArrowRight" });
  flush();
  expect(value()).toBe("0.1");
});

test("what was changed says what it was, in the place of the grinder, and goes back", () => {
  const { value } = open("2.2", 0.1, "2.4");
  expect(screen.getByText("Was 2.4")).toBeVisible();
  expect(screen.queryByText("Niche Zero")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reset grind" }));
  flush();
  expect(value()).toBe("2.4");
  expect(screen.getByText("Niche Zero")).toBeVisible();
});

test("the mark stands at what's typed, also between two notches", () => {
  const { setValue } = open("2.4");
  const atMark = () =>
    [...document.querySelectorAll<HTMLElement>("[data-mark]")].filter(({ style }) =>
      /^translate3d\(0(\.00)?px/.test(style.transform),
    ).length;
  expect(atMark()).toBe(1);
  setValue("2.45");
  flush();
  expect(atMark()).toBe(0);
});

test("a tap whose end never came doesn't spoil the next, and a second finger waits for the first", () => {
  const { value, scale } = open("2.4");
  const touch = (type: "pointerDown" | "pointerUp", pointerId: number, clientX: number, isPrimary = true) => {
    fireEvent[type](scale, { clientX, pointerId, isPrimary, button: 0 });
    flush();
  };
  touch("pointerDown", 1, 330);
  touch("pointerDown", 2, 330);
  touch("pointerUp", 2, 330);
  expect(value()).toBe("2.5");
  touch("pointerDown", 3, 330);
  touch("pointerDown", 4, 20, false);
  touch("pointerUp", 4, 20, false);
  expect(value()).toBe("2.5");
  touch("pointerUp", 3, 330);
  expect(value()).toBe("2.6");
});
