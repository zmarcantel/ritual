import { render, screen } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Section } from "./Section.tsx";

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

test("one that fails leaves the others live, and recovers when its data is good again", () => {
  const [weight, setWeight] = createSignal<number | undefined>(18);
  const [pressure, setPressure] = createSignal(1);
  render(() => (
    <>
      <Section title="Scale">
        <p>{weight()!.toFixed(1)} g</p>
      </Section>
      <Section title="Machine">
        <p>{pressure()} bar</p>
      </Section>
    </>
  ));
  expect(screen.getByText("18.0 g")).toBeVisible();

  setWeight(undefined);
  flush();
  // The old weight is gone, so that nobody takes it for live.
  expect(screen.getByLabelText("Scale")).toHaveTextContent("ScaleRitual can't show this right now.");
  expect(log).toHaveBeenCalledExactlyOnceWith("Scale can't be shown:", expect.any(TypeError));

  setPressure(9);
  flush();
  expect(screen.getByText("9 bar")).toBeVisible();

  setWeight(36);
  flush();
  expect(screen.getByText("36.0 g")).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
});
