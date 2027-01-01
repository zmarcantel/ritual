import { fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { CalibratingContext, createCalibrating } from "../drink/calibrating.ts";
import { CleaningContext, createCleaning } from "../drink/cleaning.ts";
import { createDrink, DrinkContext, type Drink } from "../drink/drink.ts";
import { createPlainSteam } from "../drink/adjusted.ts";
import { createHotWater, TeaContext } from "../drink/hot-water.ts";
import { createSharing, SharingContext } from "../drink/sharing.ts";
import { createShelf, ShelfContext } from "../drink/shelf.ts";
import { createTank, TankContext } from "../drink/tank.ts";
import { createSteeping, type Steeping } from "../drink/steeping.ts";
import { TRY_AGAIN_MS } from "../kitchen/kept.ts";
import { createUnits, UnitsContext } from "../components/units.ts";
import { createKitchen, KitchenContext, type Kitchen } from "../kitchen/kitchen.ts";
import { StationContext } from "../station/context.ts";
import type { Device, DeviceType } from "../station/devices.ts";
import type { MachineState } from "../station/machine-state.ts";
import type { ReconnectResult } from "../station/reconnect.ts";
import type { Shot } from "../station/shots.ts";
import { createTheme, ThemeContext } from "../theme/theme.ts";
import { SHOWN_FOR_MS } from "./save-notice.ts";
import { Shell } from "./Shell.tsx";

let steeping: Steeping;
let drink: Drink;
let kitchen: Kitchen;
const chime = vi.fn<() => void>();
function show(...change: Parameters<typeof createFakeStation>) {
  const station = createFakeStation(...change);
  render(() => {
    steeping = createSteeping(chime);
    kitchen = createKitchen(station);
    const hotWater = createHotWater(station, kitchen, steeping);
    drink = createDrink(station, kitchen);
    const shelf = createShelf(station, kitchen, drink);
    const tank = createTank(station, kitchen, shelf, drink, createPlainSteam(kitchen), hotWater);
    return (
      <ThemeContext value={createTheme()}>
        <StationContext value={station}>
          <KitchenContext value={kitchen}>
            <UnitsContext value={createUnits(() => kitchen.preferences.now.units)}>
              <DrinkContext value={drink}>
                <TeaContext value={{ hotWater, steeping }}>
                  <CleaningContext value={createCleaning(station, kitchen)}>
                    <CalibratingContext value={createCalibrating(station, kitchen)}>
                      <ShelfContext value={shelf}>
                        <TankContext value={tank}>
                          <SharingContext value={createSharing(station, kitchen, shelf, drink)}>
                            <Shell fit={{ type: "tablet", scale: 1, width: 1133 }}>
                              {(tab) => <h1>{tab.name}</h1>}
                            </Shell>
                          </SharingContext>
                        </TankContext>
                      </ShelfContext>
                    </CalibratingContext>
                  </CleaningContext>
                </TeaContext>
              </DrinkContext>
            </UnitsContext>
          </KitchenContext>
        </StationContext>
      </ThemeContext>
    );
  });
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

/** Which page of the settings the cog opens. It closes them again. */
function cogOpens(): string | null | undefined {
  press("Settings");
  const pages = within(screen.getByRole("navigation", { name: "Settings" })).getAllByRole("button");
  const open = pages.find((page) => page.getAttribute("aria-current") === "true")?.textContent;
  press("Settings");
  return open;
}

test.for([
  ["Brew", "Brewing"],
  ["Steam", "Milk and Steam"],
  ["Hot Water", "Water"],
  ["Clean", "Appearance"],
  ["Coffee", "Bag Scanning"],
] as const)("the cog on %s opens %s", ([tab, page]) => {
  show();
  press(tab);
  expect(cogOpens()).toBe(page);
});

const SHOT: Shot = {
  number: 1,
  id: undefined,
  phase: "over",
  seconds: 28,
  weight: 36,
  recipe: undefined,
  targetYield: 36,
  samples: [],
};
test.for([
  ["americano", "Water"],
  ["flatWhite", "Milk and Steam"],
] as const)("in %s, the cog goes by the step, and by what somebody looks back at", ([kind, page]) => {
  const station = show();
  drink.become(kind);
  flush();
  expect(cogOpens()).toBe("Brewing");
  station.change(POURING);
  station.change({
    machine: { readings: { state: { type: "ready" } } },
    shots: { latest: SHOT },
  });
  expect(cogOpens()).toBe(page);
  drink.open("setup");
  flush();
  expect(cogOpens()).toBe("Brewing");
});

test("a drink without coffee has nothing to brew, so the cog opens its milk", () => {
  show();
  drink.become("hotChocolate");
  flush();
  expect(drink.stage).toBe("setup");
  expect(cogOpens()).toBe("Milk and Steam");
});

test("while the machine runs, there's only Stop", () => {
  const station = show();
  press("Clean");
  openPanel();
  expect(panel()).not.toBeNull();
  station.change(POURING);
  expect(panel()).toBeNull();
  // What's happening has the screen.
  expect(title()).toBe("Drinks");
  const usable = screen.getAllByRole("button").filter((button) => !button.hasAttribute("disabled"));
  expect(usable.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual(["Drinks", "Stop"]);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Stop" }));
  expect(station.commands.stop).toHaveBeenCalledOnce();
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
});

test.for([
  ["espresso", "Coffee", "Drinks"],
  ["espresso", "Brew", "Brew"],
  ["steam", "Drinks", "Steam"],
  ["hotWater", "Drinks", "Hot Water"],
  ["flush", "Drinks", "Clean"],
] as const)("when %s starts on the %s tab, %s is on screen", ([type, before, after]) => {
  const station = show();
  press(before);
  station.change({ machine: { readings: { state: { type, phase: "preparing" } } } });
  expect(title()).toBe(after);
  // You're back where you were, except after an espresso, because then there's more to do.
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  expect(title()).toBe(type === "espresso" ? after : before);
});

test("cleaning runs as an espresso, but it isn't one", () => {
  const station = show({ machine: { profile: { isForDrinking: false } } });
  station.change(POURING);
  expect(title()).toBe("Clean");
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
  [{ type: "steam", phase: "waitsForStop" }, "Tap Stop to purge"],
  [{ type: "steam", phase: "ending" }, "Purging"],
  [{ type: "espresso", phase: "ending" }, "Settling"],
  [{ type: "needsWater" }, "Water tank empty"],
  [{ type: "error", reason: "errorNoAC" }, "The machine has a problem"],
])("the top bar says what the machine is doing: %o", ([state, text]) => {
  show({ machine: { readings: { state } } });
  expect(within(bar()).getByText(text)).toBeVisible();
});

test("after steam that ran out of time, only Stop can be tapped until the purge begins", () => {
  const steam = (phase: "waitsForStop" | "ending") =>
    ({ machine: { readings: { state: { type: "steam", phase } } } }) as const;
  const station = show({ scale: undefined, ...steam("waitsForStop") });
  expect(bar()).toHaveTextContent("Scale unavailableTap Stop to purge");
  const [coffee, settings] = ["Coffee", "Settings"].map((name) => screen.getByRole("button", { name }));
  expect(coffee).toBeDisabled();
  expect(settings).toBeDisabled();
  expect(screen.getByRole("button", { name: "Stop to purge" })).toBeEnabled();

  station.change(steam("ending"));
  expect(screen.queryByRole("button", { name: /^Stop/ })).toBeNull();
  expect(coffee).toBeEnabled();
  expect(settings).toBeEnabled();
});

test("a machine that's gone doesn't keep the screen locked", () => {
  const station = show({ machine: { readings: { state: { type: "steam", phase: "waitsForStop" } } } });
  station.change({ machine: { readings: undefined } });
  expect(screen.getByRole("button", { name: "Coffee" })).toBeEnabled();
  expect(document.querySelector("[data-held]")).toBeNull();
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

test("water that's low is yellow, and the panel says to refill it", () => {
  const station = show({
    devices: [device("machine", "DE1Pro")],
    machine: { water: { level: 10.4, refillLevel: 5 } },
  });
  expect(within(bar()).getByText("Water 10mm")).toHaveClass(/concern/);
  openPanel();
  expect(panel()).toHaveTextContent("Water low. Refill it soon.");
  station.change({ machine: { water: { level: 5 } } });
  expect(screen.getByRole("button", { expanded: true })).toHaveTextContent("Water tank empty");
  expect(panel()).toHaveTextContent("Fill the water tank.");
  station.change({ machine: { hasRefillKit: true } });
  expect(screen.getByRole("button", { expanded: true })).toHaveTextContent("Water 5mm");
  expect(panel()).not.toHaveTextContent("Refill it soon");
});

test("newer firmware is only in the bar when nothing else needs the space, and the panel says where to look", () => {
  const station = show({
    devices: [device("machine", "DE1Pro")],
    machine: { update: { version: "1360", notes: undefined } },
  });
  expect(within(bar()).getByText("Firmware update")).not.toHaveClass(/concern/);
  station.change({ machine: { water: { level: 10.4, refillLevel: 5 } } });
  expect(bar()).not.toHaveTextContent("Firmware update");
  openPanel();
  expect(panel()).toHaveTextContent("Firmware 1360 is out. See Updates and About in the settings.");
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

test("the panel says which machine and scale these are", () => {
  const station = show({
    devices: [device("machine", "DE1"), device("scale", "Lunar")],
    machine: { info: { model: "DE1Pro", firmware: "1352", serialNumber: "4127" } },
    scale: { firmware: "1.0.16" },
  });
  openPanel();
  expect(panel()).toHaveTextContent("DE1ProConnectedFirmware 1352. Serial number 4127");
  expect(panel()).toHaveTextContent("LunarConnectedFirmware 1.0.16");

  station.change({
    machine: { info: { model: undefined, firmware: undefined, serialNumber: "4127" } },
    scale: { firmware: undefined },
  });
  expect(panel()).toHaveTextContent("DE1ConnectedSerial number 4127");
  expect(panel()).not.toHaveTextContent("Firmware");
});

const LUNAR = device("scale", "Lunar", "disconnected");
const isGone = { devices: [LUNAR], scale: undefined };

test("Reconnect says that it's looking, and then what to do", async () => {
  const station = show(isGone);
  let answer!: (result: ReconnectResult) => void;
  station.commands.reconnect.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  openPanel();
  expect(panel()).toHaveTextContent("LunarUnavailable");
  press("Reconnect");
  expect(station.commands.reconnect).toHaveBeenCalledExactlyOnceWith(LUNAR.id);
  expect(screen.getByRole("button", { name: "Looking…" })).toBeDisabled();
  expect(panel()).not.toHaveTextContent("Unavailable");
  // Otherwise Escape wouldn't close it any more.
  expect(panel()).toHaveFocus();

  answer({ type: "notFound" });
  await screen.findByText("Not found. Turn the scale on and try again.");
  press("Reconnect");
  expect(panel()).not.toHaveTextContent("Not found");
  answer({ type: "unreachable" });
  await screen.findByText(/No answer from Decaid/);

  // It came back, and is gone again. What was said the last time is over.
  station.change({ devices: [device("scale", "Lunar")] });
  expect(panel()).toHaveTextContent("LunarConnected");
  station.change({ devices: [LUNAR] });
  expect(panel()).not.toHaveTextContent("No answer");
});

test("nothing can be reconnected while the machine sleeps, and it says why", async () => {
  const sensor = device("sensor", "Thermometer", "disconnected");
  const station = show({ devices: [LUNAR, sensor], scale: undefined });
  openPanel();
  station.change({ machine: { readings: { state: { type: "sleeping" } } }, lastBattery: { [LUNAR.id]: 85 } });
  const buttons = () => screen.getAllByRole("button", { name: "Reconnect" });
  expect(buttons()).toHaveLength(2);
  for (const button of buttons()) expect(button).toBeDisabled();
  expect(screen.getAllByText("The machine is sleeping.")).toHaveLength(2);
  expect(panel()).not.toHaveTextContent("Unavailable");
  station.change({ lastBattery: { [LUNAR.id]: 3 } });
  expect(panel()).toHaveTextContent("The machine is sleeping. Charge it meanwhile.");
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  for (const button of buttons()) expect(button).toBeEnabled();
});

test("a scale that's gone still says how full its battery was, and when that was low, to charge it", async () => {
  const station = show({ ...isGone, lastBattery: { [LUNAR.id]: 64 } });
  station.commands.reconnect.mockResolvedValue({ type: "notFound" });
  openPanel();
  expect(panel()).toHaveTextContent("Battery was 64% when it was last here");
  expect(panel()).not.toHaveTextContent("Charge");
  station.change({ lastBattery: { [LUNAR.id]: 3 } });
  expect(panel()).toHaveTextContent("Charge it, then reconnect.");
  press("Reconnect");
  await screen.findByText("Not found. Charge it, then try again.");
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

afterEach(() => vi.useRealTimers());
/** Teas that are ready after so many seconds, and the time that passes. */
function steep(teas: Readonly<Record<string, number>>) {
  for (const [name, seconds] of Object.entries(teas)) steeping.start(name, seconds);
  flush();
}
function pass(seconds: number) {
  vi.advanceTimersByTime(seconds * 1_000);
  flush();
}

test("a tea counts down in the bar, and the group makes way for it", () => {
  vi.useFakeTimers();
  const station = show();
  expect(bar()).toHaveTextContent("Group 93°");
  steep({ "Herbal Tea": 300, "Green Tea": 120 });
  pass(1);
  expect(bar()).toHaveTextContent("1:59+1");
  expect(bar()).not.toHaveTextContent("Group");
  station.change({ machine: { readings: { state: { type: "heating" }, groupTemperature: 80 } } });
  expect(bar()).toHaveTextContent("Group 80°");
  expect(bar()).not.toHaveTextContent("Water");
});

test("a tea that's ready stays until somebody has seen it", () => {
  vi.useFakeTimers();
  const station = show();
  steep({ "Herbal Tea": 300, "Green Tea": 120 });
  station.change(POURING);
  pass(120);
  expect(chime).toHaveBeenCalledOnce();
  expect(screen.queryByText("Tea ready")).toBeNull();
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  expect(bar()).toHaveTextContent("Tea ready3:00");
  station.change({ scale: undefined });
  expect(bar()).toHaveTextContent("Tea readyScale");
  openPanel();
  expect(
    within(panel()!)
      .getAllByRole("listitem")
      .map((tea) => tea.textContent),
  ).toEqual(["Green TeaReady", "Herbal Tea3:00Take it out now"]);
  fireEvent.keyDown(panel()!, { key: "Escape" });
  flush();
  expect(bar()).toHaveTextContent("Scale unavailable");
});

test("a mug that's half full keeps its tab", () => {
  const station = show();
  const run = { number: 1, what: "hotWater", seconds: 5, volume: 40, weight: 40 } as const;
  const pouring = { type: "hotWater", phase: "pouring" } as const;
  station.change({ machine: { readings: { state: pouring } }, runs: { latest: { ...run, phase: "running" } } });
  expect(title()).toBe("Hot Water");
  station.change({ machine: { readings: { state: { type: "ready" } } }, runs: { latest: { ...run, phase: "over" } } });
  expect(title()).toBe("Hot Water");
});

const steaming = (phase: "running" | "over") =>
  ({ number: 1, what: "steam", phase, seconds: 38, volume: 0, weight: undefined }) as const;

test("a drink's steam is on Drinks, and its summary stays there", () => {
  const station = show();
  drink.become("hotChocolate");
  flush();
  drink.open("milk");
  flush();
  press("Clean");
  station.change({
    machine: { readings: { state: { type: "steam", phase: "pouring" } } },
    runs: { latest: steaming("running") },
  });
  expect(title()).toBe("Drinks");
  station.change({ machine: { readings: { state: { type: "ready" } } }, runs: { latest: steaming("over") } });
  expect([title(), drink.stage]).toEqual(["Drinks", "done"]);
});

test.each([undefined, "Clean"] as const)("Drinks begins the next one after a drink, coming from %s", (from) => {
  const station = show();
  drink.become("hotChocolate");
  flush();
  drink.open("milk");
  flush();
  station.change({
    machine: { readings: { state: { type: "steam", phase: "pouring" } } },
    runs: { latest: steaming("running") },
  });
  station.change({ machine: { readings: { state: { type: "ready" } } }, runs: { latest: steaming("over") } });
  expect([title(), drink.stage]).toEqual(["Drinks", "done"]);
  if (from) press(from);
  press("Drinks");
  expect([title(), drink.stage, drink.kind]).toEqual(["Drinks", "setup", "hotChocolate"]);
});

/** Changes something that Decaid keeps, and lets it answer. */
async function changeMilk(): Promise<void> {
  kitchen.steam.change((now) => ({ ...now, seconds: now.seconds + 1 }));
  await vi.advanceTimersByTimeAsync(0);
  flush();
}
const NOT_SAVED = /Not saved\. Decaid refused it\./;

test("the bar says for a while that something wasn't saved", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const station = show();
  station.commands.keep.mockResolvedValue({ type: "refused", reason: "no" });
  await changeMilk();
  expect(bar()).toHaveTextContent(NOT_SAVED);
  await vi.advanceTimersByTimeAsync(SHOWN_FOR_MS);
  flush();
  expect(bar()).not.toHaveTextContent(/Not saved/);
  expect(bar()).toHaveTextContent("Ready");
});

test("what matters more takes the place of what wasn't saved", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const station = show();
  station.commands.keep.mockResolvedValue({ type: "refused", reason: "no" });
  await changeMilk();
  station.change({ scale: undefined });
  expect(bar()).toHaveTextContent("Scale unavailable");
  expect(bar()).not.toHaveTextContent(/Not saved/);
});

test("what isn't saved yet is a label in the bar until it is, also when something is wrong", async () => {
  vi.useFakeTimers();
  const station = show();
  station.commands.keep.mockResolvedValueOnce({ type: "unreachable" });
  await changeMilk();
  expect(bar()).toHaveTextContent("Not saved yet");
  expect(bar()).toHaveTextContent("Ready");
  station.change({ scale: undefined });
  expect(bar()).toHaveTextContent(/Scale unavailable.*Not saved yet/);
  await vi.advanceTimersByTimeAsync(TRY_AGAIN_MS);
  flush();
  expect(bar()).not.toHaveTextContent("Not saved yet");
});
