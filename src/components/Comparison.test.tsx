import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import type { CommandResult } from "../station/command.ts";
import { Comparison, type Difference, type Side } from "./Comparison.tsx";

const GRIND: Difference = { name: "Grind", ritual: "29", other: "27" };
const DOSE: Difference = { name: "Dose", ritual: "18g", other: "20g" };

function show(differences: readonly Difference[], result: CommandResult = { type: "done" }) {
  const use = vi.fn<(side: Side) => Promise<CommandResult>>(() => Promise.resolve(result));
  const onClose = vi.fn<() => void>();
  render(() => <Comparison title="Morning Flat White" differences={differences} use={use} onClose={onClose} />);
  const press = async (name: string) => {
    fireEvent.click(screen.getByRole("button", { name }));
    // Lets the promise, and then Solid, have a turn.
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { use, onClose, press };
}

test("with one difference, the buttons have the values", async () => {
  const { use, onClose, press } = show([GRIND]);
  await press("Use 27");
  expect(use.mock.calls).toEqual([["other"]]);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("with several, a whole side is chosen", async () => {
  const { use, press } = show([GRIND, DOSE]);
  expect(screen.getAllByRole("row").map((row) => row.textContent)).toEqual([
    "RitualOther app",
    "Grind2927",
    "Dose18g20g",
  ]);
  await press("Use Ritual's");
  expect(use.mock.calls).toEqual([["ritual"]]);
});

test("not now changes nothing", async () => {
  const { use, onClose, press } = show([GRIND]);
  await press("Not now");
  expect(use).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("it stays open and says so if it didn't work", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { onClose, press } = show([GRIND], { type: "refused", reason: "no" });
  await press("Use 27");
  expect(screen.getByRole("alert")).toHaveTextContent("Decaid didn't allow it.");
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Use 27" })).toBeEnabled();
});
