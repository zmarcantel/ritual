import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { SEND_AFTER_MS } from "../drink/draft.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { KEEP_AFTER_MS } from "../kitchen/kept.ts";
import { createWakeUps, WakeUpsContext } from "../shell/wake-ups.ts";
import { StationContext } from "../station/context.ts";
import type { WakeUpId } from "../station/rest.ts";
import { createTheme, ThemeContext } from "../theme/theme.ts";
import { Settings } from "./Settings.tsx";

/** A Wednesday. */
beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 11, 30, 21, 41) }));
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

const ONE = "one" as WakeUpId;
const EARLY = { id: ONE, at: 390, days: [1, 2, 3, 4, 5], isOn: true, staysOnFor: 60 } as const;

async function show(change: Parameters<typeof createFakeStation>[0] = {}) {
  const station = createFakeStation(change);
  render(() => {
    const kitchen = createKitchen(station);
    return (
      <ThemeContext value={createTheme()}>
        <StationContext value={station}>
          <KitchenContext value={kitchen}>
            <WakeUpsContext value={createWakeUps(station, kitchen)}>
              <Settings onDone={() => {}} />
            </WakeUpsContext>
          </KitchenContext>
        </StationContext>
      </ThemeContext>
    );
  });
  await pass();
  return station;
}
async function pass(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  flush();
}
async function press(name: string | RegExp): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name }));
  await pass();
}
const sheet = () => screen.queryByRole("dialog");

test("a new wake-up time is for workdays, unless somebody says otherwise", async () => {
  const station = await show();
  await press("Add a wake-up time");
  expect(sheet()).toHaveTextContent("Monday to Friday");
  await press("Saturday");
  await press("8h");
  await press("Save");
  expect(station.commands.addWakeUp).toHaveBeenCalledExactlyOnceWith({
    at: 390,
    days: [1, 2, 3, 4, 5, 6],
    isOn: true,
    staysOnFor: 480,
  });
  expect(sheet()).toBeNull();
});

test("without any days it's for once, which only Ritual knows", async () => {
  const station = await show({ rest: { wakeUps: [EARLY] } });
  await press(/6:30/);
  for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) await press(day);
  expect(sheet()).toHaveTextContent("Once, tomorrow");
  await press("Save");
  // Decaid can only repeat, so it's for tomorrow's day.
  expect(station.commands.changeWakeUp).toHaveBeenCalledExactlyOnceWith(ONE, {
    at: 390,
    days: [4],
    isOn: true,
    staysOnFor: 60,
  });
  const at = new Date(2026, 11, 31, 6, 30).getTime();
  await pass(KEEP_AFTER_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith("once", { all: [{ id: ONE, at }] });
  expect(screen.getByRole("button", { name: /6:30/ })).toHaveTextContent("Once, tomorrow");
  // And afterward it has to go.
  await pass(9 * 60 * 60_000);
  expect(station.commands.removeWakeUp).not.toHaveBeenCalled();
  await pass(60 * 60_000 + 60_000);
  expect(station.commands.removeWakeUp).toHaveBeenCalledWith(ONE);
});

test("one for once that's turned on again is for the next such day", async () => {
  const at = new Date(2026, 11, 28, 6, 30).getTime();
  const station = await show({
    rest: { wakeUps: [{ ...EARLY, days: [1], isOn: false }] },
    store: { all: { once: { all: [{ id: ONE, at }] } } },
  });
  expect(station.commands.removeWakeUp).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("switch", { name: "Wake at 6:30 AM" }));
  await pass();
  expect(station.commands.changeWakeUp).toHaveBeenCalledExactlyOnceWith(ONE, { isOn: true, days: [4] });
});

test("what Decaid refuses is said, and the sheet stays", async () => {
  const station = await show({ rest: { wakeUps: [EARLY] } });
  station.commands.removeWakeUp.mockResolvedValue({ type: "unreachable" });
  await press(/6:30/);
  await press("Remove");
  expect(within(sheet()!).getByRole("alert")).toHaveTextContent("No answer from Decaid.");
});

test("how long until it sleeps goes down to never", async () => {
  const station = await show({ rest: { sleepsAfter: 5 } });
  fireEvent.pointerDown(screen.getByRole("button", { name: "Less sleep after" }), { button: 0 });
  fireEvent.pointerUp(screen.getByRole("button", { name: "Less sleep after" }));
  flush();
  expect(screen.getByText("Never")).toBeVisible();
  await pass(SEND_AFTER_MS);
  expect(station.commands.sleepAfter).toHaveBeenCalledExactlyOnceWith(0);
});

test("light and dark are here, and so is what's on screen while the machine sleeps", async () => {
  const station = await show();
  await press("Screen");
  await press("Light");
  expect(document.documentElement.dataset.theme).toBe("light");
  await press("Off");
  await press("Black");
  expect(screen.getByRole("group", { name: "Brightness at night" })).toHaveTextContent("Lowest");
  fireEvent.pointerDown(screen.getByRole("button", { name: "More brightness by day" }), { button: 0 });
  fireEvent.pointerUp(screen.getByRole("button", { name: "More brightness by day" }));
  flush();
  // There are no photos to say anything about.
  expect(screen.queryByText("Next photo every")).toBeNull();
  await pass(KEEP_AFTER_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith("screensaver", {
    shows: "black",
    clock: "off",
    photoTime: 10,
    brightnessByDay: 45,
    brightnessAtNight: 0,
  });
});
