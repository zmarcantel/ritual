import { fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { expect, test } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { StationContext } from "../station/context.ts";
import type { Device, DeviceType } from "../station/devices.ts";
import type { MachineState } from "../station/machine-state.ts";
import { createTheme, ThemeContext } from "../theme/theme.ts";
import { Shell } from "./Shell.tsx";

function show(...change: Parameters<typeof createFakeStation>) {
  const station = createFakeStation(...change);
  render(() => (
    <ThemeContext value={createTheme()}>
      <StationContext value={station}>
        <Shell fit={{ type: "tablet", scale: 1, width: 1133 }}>{(tab) => <h1>{tab.name}</h1>}</Shell>
      </StationContext>
    </ThemeContext>
  ));
  return station;
}
function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  flush();
}
const bar = () => screen.getByRole("button", { expanded: false });
const title = () => screen.getByRole("heading").textContent;
const panel = () => screen.queryByRole("dialog", { name: "Machine and devices" });
function openPanel() {
  fireEvent.click(bar());
  flush();
}
const POURING = { machine: { readings: { state: { type: "espresso", phase: "pouring" } } } } as const;
const device = <Type extends DeviceType>(type: Type, name: string, state: Device["state"] = "connected") =>
  ({ id: name, name, type, state, isShotScale: type === "scale" }) as unknown as Device;

test("tabs open, and the open one says so", () => {
  show();
  expect(title()).toBe("Drinks");
  press("Hot Water");
  expect(title()).toBe("Hot Water");
  expect(screen.getByRole("button", { name: "Hot Water" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("button", { name: "Drinks" })).not.toHaveAttribute("aria-current");
});

test("while the machine runs, there's only Stop", () => {
  const station = show();
  press("Clean");
  openPanel();
  expect(panel()).not.toBeNull();
  station.change(POURING);
  expect(panel()).toBeNull();
  expect(title()).toBe("Clean");
  const usable = screen.getAllByRole("button").filter((button) => !button.hasAttribute("disabled"));
  expect(usable.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([
    "Light",
    "Stop",
    "Clean",
  ]);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Stop" }));
  expect(station.commands.stop).toHaveBeenCalledOnce();
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
});

test("Stop is there when the machine isn't responding, because it may still be making something", () => {
  show({ machine: { readings: undefined } });
  expect(screen.getByRole("button", { name: "Stop" })).toBeEnabled();
});

test.for<[MachineState, string]>([
  [{ type: "ready" }, "Ready"],
  [{ type: "sleeping" }, "Asleep"],
  [{ type: "heating" }, "Heating"],
  [{ type: "steam", phase: "pouring" }, "Steaming"],
  [{ type: "steam", phase: "ending" }, "Purging"],
  [{ type: "espresso", phase: "ending" }, "Settling"],
  [{ type: "needsWater" }, "Water tank empty"],
  [{ type: "error", reason: "errorNoAC" }, "The machine has a problem"],
])("the top bar says what the machine is doing: %o", ([state, text]) => {
  show({ machine: { readings: { state } } });
  expect(within(bar()).getByText(text)).toBeVisible();
});

test("the top bar has what's measured, with units", () => {
  const station = show({
    scale: { readings: { weight: 18.04 } },
    machine: { readings: { groupTemperature: 92.96 }, water: { level: 31.8, refillLevel: 5 } },
  });
  // Not 93°, which would say that it's there.
  for (const text of ["18.0g", "Water 32mm", "Group 92°"]) expect(bar()).toHaveTextContent(text);
  station.change({ scale: undefined });
  expect(bar()).toHaveTextContent("Scale unavailable");
  station.change({ machine: undefined });
  expect(bar()).toHaveTextContent("Machine unavailable");
});

test("a scale that's gone while the machine sleeps is nothing to warn about", () => {
  show({ scale: undefined, machine: { readings: { state: { type: "sleeping" } } } });
  expect(bar()).toHaveTextContent("Asleep");
});

test("the scale's battery stands out at 20% or less, and the panel always has it", () => {
  const station = show({
    devices: [device("scale", "Lunar"), device("machine", "DE1Pro")],
    scale: { readings: { battery: 21 } },
  });
  expect(bar()).not.toHaveTextContent("battery");
  openPanel();
  const row = () => screen.getByText("Lunar").parentElement!.parentElement!.parentElement!;
  expect(row()).toHaveTextContent("21%");
  expect(row()).not.toHaveTextContent("Charge");
  station.change({ scale: { readings: { battery: 20 } } });
  expect(screen.getByRole("button", { expanded: true })).toHaveTextContent("battery low");
  expect(row()).toHaveTextContent("Battery low. Charge it soon.");
  expect(row()).toHaveTextContent("20%");
  station.change({ scale: { readings: { battery: undefined } } });
  expect(row()).not.toHaveTextContent("%");
  expect(row()).not.toHaveTextContent("Charge");
});

test("a low battery isn't hidden by something worse", () => {
  show({ scale: { readings: { battery: 5 } }, machine: { readings: { state: { type: "needsWater" } } } });
  expect(bar()).toHaveTextContent("Water tank empty");
  expect(within(bar()).getByText("Scale")).toBeVisible();
});

test("the panel lists devices in an order of its own, and says which are missed", () => {
  show({
    devices: [
      device("sensor", "Thermometer", "disconnected"),
      device("scale", "Lunar", "disconnected"),
      device("machine", "DE1Pro"),
    ],
    machine: { readings: { state: { type: "heating" }, groupTemperature: 86 } },
  });
  openPanel();
  const text = panel()!.textContent;
  expect(text).toMatch(/DE1ProConnected.*Heating to 93°.*LunarUnavailable.*ThermometerNot connected/);
  fireEvent.keyDown(panel()!, { key: "Escape" });
  flush();
  expect(panel()).toBeNull();
});

test("the machine is put to sleep, and woken", async () => {
  const station = show();
  press("Put the machine to sleep");
  expect(station.commands.sleep).toHaveBeenCalledOnce();
  station.change({ machine: { readings: { state: { type: "sleeping" } } } });
  // Not until the first command is done.
  const wake = await screen.findByRole("button", { name: "Wake the machine" });
  await waitFor(() => expect(wake).toBeEnabled());
  fireEvent.click(wake);
  expect(station.commands.wake).toHaveBeenCalledOnce();
});
