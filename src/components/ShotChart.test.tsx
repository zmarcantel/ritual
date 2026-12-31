import { fireEvent, render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { beforeEach, expect, test } from "vitest";
import { FIRST_UNITS } from "../kitchen/kitchen.ts";
import type { ChartShot } from "./chart-shape.ts";
import { ShotChart } from "./ShotChart.tsx";
import { createUnits, UnitsContext } from "./units.ts";

beforeEach(() => {
  Object.assign(Element.prototype, { setPointerCapture: () => {} });
});

/** Ten samples a second. */
const shotOf = (seconds: number, pressure: number): ChartShot => ({
  samples: Array.from({ length: seconds * 10 + 1 }, (_, index) => ({
    seconds: index / 10,
    pressure,
    flow: 2,
    weight: index < 50 ? undefined : index / 10,
  })),
  targetYield: 36,
});
function show() {
  render(() => (
    <UnitsContext value={createUnits(() => FIRST_UNITS)}>
      <ShotChart width={600} height={140} shot={shotOf(28, 8.6)} behind={shotOf(20, 9)} caption="This shot" canBeRead />
    </UnitsContext>
  ));
  const reader = screen.getByRole("slider", { name: "Read the chart" });
  // From 44 to 526 is 32 seconds.
  reader.getBoundingClientRect = () => ({ left: 0, width: 600 }) as DOMRect;
  return reader;
}
const at = (seconds: number) => 44 + ((526 - 44) * seconds) / 32;

test("a finger reads the numbers at that moment, with the shot before beside them", () => {
  const reader = show();
  expect(screen.getByText("This shot")).toBeInTheDocument();
  fireEvent.pointerDown(reader, { pointerId: 1, clientX: at(12.3), buttons: 1 });
  flush();
  expect(reader).toHaveAttribute("aria-valuetext", "12.3s, Pressure 8.6bar, Flow 2.0ml/s, Weight 12.3g");
  expect(screen.getByText("9.0bar")).toBeInTheDocument();
  expect(screen.queryByText("This shot")).toBeNull();
  // The one before was over by then.
  fireEvent.pointerMove(reader, { pointerId: 1, clientX: at(25), buttons: 1 });
  flush();
  expect(screen.getByText("25.0s")).toBeInTheDocument();
  expect(screen.queryByText("9.0bar")).toBeNull();
  // It stays when the finger is lifted, and past the end it's the last one.
  fireEvent.pointerMove(reader, { pointerId: 1, clientX: 599, buttons: 1 });
  fireEvent.pointerLeave(reader);
  flush();
  expect(screen.getByText("28.0s")).toBeInTheDocument();
  fireEvent.blur(reader);
  flush();
  expect(screen.getByText("This shot")).toBeInTheDocument();
});

test("the time is on the axis below the line, and a mark that's too close gives way", () => {
  const reader = show();
  fireEvent.pointerDown(reader, { pointerId: 1, clientX: at(10.5), buttons: 1 });
  flush();
  expect(Number(screen.getByText("10.5s").getAttribute("x"))).toBeCloseTo(at(10.5));
  expect(screen.getByText("10.5s").getAttribute("y")).toBe(screen.getByText("20s").getAttribute("y"));
  expect(screen.getByText("10s")).toHaveAttribute("data-gives-way");
  expect(screen.getByText("20s")).not.toHaveAttribute("data-gives-way");
});

test("a mouse reads without being pressed, and arrow keys go from sample to sample", () => {
  const reader = show();
  fireEvent.pointerMove(reader, { pointerType: "mouse", clientX: at(3), buttons: 0 });
  flush();
  // The scale said nothing yet.
  expect(reader).toHaveAttribute("aria-valuetext", "3.0s, Pressure 8.6bar, Flow 2.0ml/s, Weight –");
  fireEvent.pointerLeave(reader);
  flush();
  expect(reader).toHaveAttribute("aria-valuetext", "Nothing yet");
  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft"]) {
    fireEvent.keyDown(reader, { key });
    flush();
  }
  expect(screen.getByText("0.1s")).toBeInTheDocument();
  fireEvent.keyDown(reader, { key: "End" });
  flush();
  expect(screen.getByText("28.0s")).toBeInTheDocument();
});
