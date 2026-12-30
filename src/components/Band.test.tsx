import { render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as motion from "../theme/motion.ts";
import { Band, type BandState } from "./Band.tsx";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const milk = { filling: "milk", width: 736, height: 240, kind: "weight" } as const;
const slants = () =>
  [...document.querySelectorAll<HTMLElement>("[class*=color]")]
    .map(({ style }) => style.transform)
    .filter((transform) => transform.startsWith("matrix"));

test("a screen reader has its number and words only once", () => {
  render(() => <Band {...milk} number="77" below="83g to go" part={77 / 160} />);
  const heard = screen.getAllByText("83g to go").filter((element) => !element.closest("[aria-hidden]"));
  expect(heard).toHaveLength(1);
});

test("while milk is poured its edge has waves, and at rest nothing runs", () => {
  vi.spyOn(motion, "isStill").mockReturnValue(false);
  const [part, setPart] = createSignal(0.2);
  render(() => <Band {...milk} number="77" part={part()} />);
  flush();
  setPart(0.6);
  flush();
  vi.advanceTimersByTime(400);
  expect(new Set(slants()).size).toBeGreaterThan(5);
  vi.advanceTimersByTime(20_000);
  expect(vi.getTimerCount()).toBe(0);
  expect(new Set(slants())).toEqual(new Set(["matrix(1, 0, 0, 1, 441.6, 0)"]));
});

test("with reduced motion the edge is at the new weight at once", () => {
  vi.spyOn(motion, "isStill").mockReturnValue(true);
  const [part, setPart] = createSignal(0.2);
  render(() => <Band {...milk} number="77" part={part()} />);
  setPart(0.5);
  flush();
  expect(vi.getTimerCount()).toBe(0);
  expect(new Set(slants())).toEqual(new Set(["matrix(1, 0, 0, 1, 368, 0)"]));
});

test("it flashes once for each time the count goes up, and not when it appears", () => {
  vi.spyOn(motion, "isStill").mockReturnValue(false);
  const flash = vi.spyOn(motion, "flashLight").mockImplementation(() => {});
  const [flashes, setFlashes] = createSignal(1);
  render(() => <Band {...milk} filling="steam" number="29" part={0.97} flashes={flashes()} />);
  flush();
  expect(flash).not.toHaveBeenCalled();
  setFlashes(2);
  flush();
  expect(flash).toHaveBeenCalledTimes(1);
});

test.for<BandState>(["right", "done"])("it's %s in a way that styles can see", (state) => {
  const { container } = render(() => <Band {...milk} number="160" part={1} state={state} />);
  expect(container.firstElementChild).toHaveAttribute("data-state", state);
});
