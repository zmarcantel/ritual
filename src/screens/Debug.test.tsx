import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { StationContext } from "../station/context.ts";
import type { GrinderRecordId } from "../station/grinder.ts";
import type { MachineState } from "../station/machine-state.ts";
import { Debug } from "./Debug.tsx";

function show(...change: Parameters<typeof createFakeStation>) {
  const station = createFakeStation(...change);
  render(() => (
    <StationContext value={station}>
      <Debug />
    </StationContext>
  ));
  return station;
}
const button = (name: string) => screen.queryByRole("button", { name });
const row = (name: string) => screen.queryByText(name)?.nextElementSibling?.textContent;

test("readings are shown as they change, without making the page anew", () => {
  const station = show();
  expect(row("Pressure")).toBe("0.0 bar (target 0.0)");
  const pressure = screen.getByText("Pressure");
  station.change({ machine: { readings: { pressure: 8.96, targetPressure: 9 } } });
  expect(row("Pressure")).toBe("9.0 bar (target 9.0)");
  expect(row("Group")).toBe("93.0 °C (target 93.0)");
  expect(screen.getByText("Pressure")).toBe(pressure);
});

test.for<[MachineState, string]>([
  [{ type: "sleeping" }, "Asleep"],
  [{ type: "heating" }, "Heating"],
  [{ type: "ready" }, "Ready"],
  [{ type: "hotWater", phase: "pouring" }, "Hot water: pouring"],
  [{ type: "needsWater" }, "Needs water"],
  [{ type: "error", reason: "errorNoAC" }, "Error: errorNoAC"],
  [{ type: "busy", task: "descaling" }, "Busy: descaling"],
])("what the machine is doing: %o", ([state, text]) => {
  show({ machine: { readings: { state } } });
  expect(screen.getByRole("status")).toHaveTextContent(text);
});

test("a machine that can be started from the screen is told what to make", () => {
  const station = show();
  expect(button("Start steam")).toBeNull();
  station.change({ machine: { starting: { type: "fromScreen" } } });
  fireEvent.click(button("Start steam")!);
  expect(station.commands.start).toHaveBeenCalledExactlyOnceWith("steam");
});

test("Stop is there even when the machine isn't responding, and says when it didn't work", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const station = show({ machine: { readings: undefined } });
  expect(screen.getByText("The machine isn't responding.")).toBeVisible();
  station.commands.stop.mockResolvedValue({ type: "refused", reason: "no" });
  fireEvent.click(button("Stop")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Decaid didn't allow it.");
  expect(station.commands.stop).toHaveBeenCalledOnce();
  log.mockRestore();
});

test("the scale can go, and come back", () => {
  const station = show({ scale: { readings: { weight: 18.04 } } });
  expect(row("Weight")).toBe("18.0 g");
  station.change({ scale: { readings: undefined } });
  expect(screen.getByText("The scale isn't responding.")).toBeVisible();
  station.change({ scale: undefined });
  expect(screen.getByText("No scale.")).toBeVisible();
  station.change({ scale: {} });
  expect(row("Weight")).toBe("0.0 g");
});

test("a grinder record that something else changed says so, and keeps what Ritual saved", () => {
  const record = { id: "one" as GrinderRecordId, brand: "Niche", model: "Zero" };
  const station = show({ grinder: { records: [{ ...record, changedElsewhere: undefined }] } });
  expect(screen.getByText("Niche Zero")).toBeVisible();
  station.change({ grinder: { records: [{ ...record, changedElsewhere: { model: "Eureka Mignon" } }] } });
  expect(screen.getByText("Niche Zero (changed elsewhere)")).toBeVisible();
});
