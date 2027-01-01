import { SEND_EVERY_MS } from "../station/limited.ts";
import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createPlainSteam } from "../drink/adjusted.ts";
import { CleaningContext, createCleaning } from "../drink/cleaning.ts";
import { CalibratingContext, createCalibrating, type Calibrating } from "../drink/calibrating.ts";
import { createDrink, DrinkContext, type Drink } from "../drink/drink.ts";
import { createHotWater, TeaContext } from "../drink/hot-water.ts";
import { createSharing, SharingContext } from "../drink/sharing.ts";
import { createShelf, ShelfContext } from "../drink/shelf.ts";
import { createSteeping } from "../drink/steeping.ts";
import { createTank, TankContext } from "../drink/tank.ts";
import { createUnits, UnitsContext } from "../components/units.ts";
import { FIRST_UNITS, createKitchen, KitchenContext, type Kitchen } from "../kitchen/kitchen.ts";
import { withMilk } from "../kitchen/milks.ts";
import { createFastEnough, FastEnoughContext } from "../patterns/fast-enough.ts";
import { version } from "../public/skin-manifest.json";
import { createGatherings, GatheringsContext } from "../pictures/gathering.ts";
import { createWakeUps, WakeUpsContext } from "../shell/wake-ups.ts";
import { createWeather, WeatherContext, type WeatherSource } from "../shell/weather.ts";
import { StationContext } from "../station/context.ts";
import type { Plugin, PluginId } from "../station/plugins.ts";
import type { ProfileId, SavedProfile } from "../station/profiles.ts";
import { NOT_RATED, type CountedShot, type ShotId } from "../station/saved-shot.ts";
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

/** With the wake-up times open. */
async function showSleep(change?: Parameters<typeof createFakeStation>[0]) {
  const station = await show(change);
  await press("Sleep and Wake");
  return station;
}
let kitchen: Kitchen;
let drink: Drink;
let calibrating: Calibrating;
const find = vi.fn<WeatherSource["find"]>();
async function show(change: Parameters<typeof createFakeStation>[0] = {}, frameMs = 1, gatherings = createGatherings) {
  const station = createFakeStation(change);
  render(() => {
    kitchen = createKitchen(station);
    drink = createDrink(station, kitchen);
    calibrating = createCalibrating(station, kitchen);
    const shelf = createShelf(station, kitchen, drink);
    const steeping = createSteeping(() => {});
    const hotWater = createHotWater(station, kitchen, steeping);
    const tank = createTank(station, kitchen, shelf, drink, createPlainSteam(kitchen), hotWater);
    return (
      <ThemeContext value={createTheme()}>
        <StationContext value={station}>
          <KitchenContext value={kitchen}>
            <UnitsContext value={createUnits(() => kitchen.preferences.now.units)}>
              <WakeUpsContext value={createWakeUps(station, kitchen)}>
                <FastEnoughContext value={createFastEnough(async () => frameMs)}>
                  <GatheringsContext value={gatherings(station, kitchen)}>
                    <ShelfContext value={shelf}>
                      <TeaContext value={{ hotWater, steeping }}>
                        <CleaningContext value={createCleaning(station, kitchen)}>
                          <TankContext value={tank}>
                            <DrinkContext value={drink}>
                              <CalibratingContext value={calibrating}>
                                <WeatherContext
                                  value={createWeather(kitchen, { forecast: async () => undefined, find })}
                                >
                                  <SharingContext value={createSharing(station, kitchen, shelf, drink)}>
                                    <Settings startsAt="display" onDone={() => {}} />
                                  </SharingContext>
                                </WeatherContext>
                              </CalibratingContext>
                            </DrinkContext>
                          </TankContext>
                        </CleaningContext>
                      </TeaContext>
                    </ShelfContext>
                  </GatheringsContext>
                </FastEnoughContext>
              </WakeUpsContext>
            </UnitsContext>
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
  const station = await showSleep();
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
  const station = await showSleep({ rest: { wakeUps: [EARLY] } });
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
  await pass(SEND_EVERY_MS);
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
  const station = await showSleep({
    rest: { wakeUps: [{ ...EARLY, days: [1], isOn: false }] },
    store: { all: { once: { all: [{ id: ONE, at }] } } },
  });
  expect(station.commands.removeWakeUp).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("switch", { name: "Wake at 6:30 AM" }));
  await pass();
  expect(station.commands.changeWakeUp).toHaveBeenCalledExactlyOnceWith(ONE, { isOn: true, days: [4] });
});

test("what Decaid refuses is said, and the sheet stays", async () => {
  const station = await showSleep({ rest: { wakeUps: [EARLY] } });
  station.commands.removeWakeUp.mockResolvedValue({ type: "unreachable" });
  await press(/6:30/);
  await press("Remove");
  expect(within(sheet()!).getByRole("alert")).toHaveTextContent("No answer from Decaid.");
});

test("how long until it sleeps goes down to never", async () => {
  const station = await showSleep({ rest: { sleepsAfter: 5 } });
  fireEvent.pointerDown(screen.getByRole("button", { name: "Less sleep after" }), { button: 0 });
  fireEvent.pointerUp(screen.getByRole("button", { name: "Less sleep after" }));
  flush();
  expect(screen.getByText("Never")).toBeVisible();
  await pass(SEND_EVERY_MS);
  expect(station.commands.sleepAfter).toHaveBeenCalledExactlyOnceWith(0);
});

test("the drink's pages come first, in the order of its steps, and sleep and the screensaver are next to each other", async () => {
  await show();
  const pagesOf = (section: string) =>
    within(screen.getByRole("group", { name: section }))
      .getAllByRole("button")
      .map(({ textContent }) => textContent);
  expect(pagesOf("Making drinks")).toEqual(["Brewing", "Milk and Steam", "Water"]);
  expect(pagesOf("Ritual")).toEqual(["Display", "Sleep and Wake", "Screensaver", "AI", "Totals"]);
  expect(pagesOf("Decaid")).toEqual(["Plugins", "System"]);
  expect(screen.getByRole("button", { name: "Display" })).toHaveAttribute("aria-current", "true");
  await press("Light");
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("the screensaver leads to the hours of the night, and the menu to the start of their page", async () => {
  const scrolled = vi.fn<Element["scrollIntoView"]>();
  Element.prototype.scrollIntoView = scrolled;
  await show();
  await press("Screensaver");
  await press("Change hours");
  expect(screen.getByRole("button", { name: "Sleep and Wake" })).toHaveAttribute("aria-current", "true");
  expect(scrolled.mock.contexts).toEqual([screen.getByRole("region", { name: "Night" })]);
  await press("Screensaver");
  await press("Sleep and Wake");
  expect(scrolled).toHaveBeenCalledOnce();
});

const choose = (label: string, name: string) => {
  const list = screen.getByRole<HTMLSelectElement>("combobox", { name: label });
  fireEvent.change(list, { target: { value: within(list).getByRole<HTMLOptionElement>("option", { name }).value } });
  flush();
};

test("the screensaver has only the options that go with what it shows", async () => {
  const station = await show();
  await press("Screensaver");
  expect(screen.getByText("Next picture every")).toBeVisible();
  await press("Black");
  expect(screen.queryByText("Next picture every")).toBeNull();
  expect(screen.queryByRole("button", { name: "Add photos" })).toBeNull();
  await press("Corners");
  choose("Top right", "Clock");
  fireEvent.click(within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name: "Off" }));
  await pass();
  expect(screen.queryByRole("group", { name: "Layout" })).toBeNull();
  // It still dims, so how much can still be set.
  expect(screen.getByRole("group", { name: "Brightness at night" })).toHaveTextContent("Lowest");
  fireEvent.pointerDown(screen.getByRole("button", { name: "More brightness by day" }), { button: 0 });
  fireEvent.pointerUp(screen.getByRole("button", { name: "More brightness by day" }));
  await pass(SEND_EVERY_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith("screensaver", {
    shows: "off",
    layout: "corners",
    // It was at the bottom left, and there's only one.
    widgets: { wide: "clock", topLeft: "none", topRight: "clock", bottomLeft: "none", bottomRight: "none" },
    shadeTop: 60,
    shadeBottom: 60,
    clockFont: "geist",
    widgetFont: "geist",
    gray: "night",
    pattern: "silk",
    patternSpeed: 100,
    photoTime: 10,
    newEvery: 7,
    brightnessByDay: 45,
    brightnessAtNight: 0,
  });
});

test("each shade is there only where it does something", async () => {
  await show();
  await press("Screensaver");
  const shade = (side: string) => screen.queryByRole("group", { name: `Shade at the ${side}` });
  // Center has no widgets at first, besides its clock.
  expect([shade("top"), shade("bottom")]).toEqual([null, null]);
  await press("Low");
  expect(shade("top")).toBeNull();
  expect(shade("bottom")).toHaveTextContent("60%");
  // Its clock isn't in a corner, so none is offered there.
  expect(
    within(screen.getByRole("combobox", { name: "Bottom left" })).queryByRole("option", { name: "Clock" }),
  ).toBeNull();
  await press("Wide");
  choose("Top left", "Water");
  expect(shade("top")).toBeVisible();
  expect(screen.getByRole("region", { name: "Widget options" })).toContainElement(shade("top"));
  await press("Black");
  expect([shade("top"), shade("bottom")]).toEqual([null, null]);
});

test("a pattern has its own speed, and says what it's drawn from", async () => {
  const station = await show({ curves: { all: [] } });
  await press("Screensaver");
  await press("Pattern");
  expect(screen.getByText("Drawn from made-up shots, until there are some of yours")).toBeVisible();
  expect(screen.queryByText("Next picture every")).toBeNull();
  expect(screen.getByRole("group", { name: "Black and white" })).toBeVisible();
  const speed = screen.getByRole("slider", { name: "Speed" });
  expect(speed).toHaveValue("0.5");
  fireEvent.input(speed, { target: { value: "0.25" } });
  await press("Breath");
  await pass(SEND_EVERY_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith(
    "screensaver",
    expect.objectContaining({ shows: "pattern", pattern: "breath", patternSpeed: 65 }),
  );
});

test("a tablet that's too slow has no patterns, and a note at the end says so", async () => {
  await show({}, 44);
  await press("Screensaver");
  expect(screen.getByText("Patterns aren't available on this tablet.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Pattern" })).toBeNull();
  cleanup();
  // Another tablet chose it.
  await show({ store: { all: { screensaver: { shows: "pattern" } } } }, 44);
  await press("Screensaver");
  expect(screen.getByText(/^Another tablet shows a pattern/)).toBeVisible();
  expect(screen.queryByRole("slider")).toBeNull();
});

test("a shot that nothing weighs can run on, once Decaid has agreed", async () => {
  const station = await show();
  await press("Brewing");
  const isStopped = () => screen.getByRole("switch", { name: "Stop if the scale is lost" });
  expect(isStopped()).toHaveAttribute("aria-checked", "true");
  station.commands.turnSafety.mockResolvedValueOnce({ type: "unreachable" });
  fireEvent.click(isStopped());
  await pass();
  expect(station.commands.turnSafety).toHaveBeenLastCalledWith(false);
  expect(isStopped()).toHaveAttribute("aria-checked", "true");
  expect(screen.queryByText(/^No shot starts/)).toBeNull();

  station.change({ safety: { isOn: false } });
  await pass();
  expect(isStopped()).toHaveAttribute("aria-checked", "false");
  fireEvent.click(isStopped());
  await pass();
  expect(station.commands.turnSafety).toHaveBeenLastCalledWith(true);
});

test("a shot can go on when nothing lands on the scale, whatever is set for a lost scale", async () => {
  const station = await show();
  await press("Brewing");
  const name = "Stop if the weight doesn't go up";
  const isStopped = () => screen.getByRole("switch", { name });
  expect(isStopped()).toHaveAttribute("aria-checked", "true");
  fireEvent.click(isStopped());
  await pass(SEND_EVERY_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith("brewing", { whenNothingLands: "goByWater" });
  expect(isStopped()).toHaveAttribute("aria-checked", "false");
  station.change({ safety: { isOn: false } });
  await pass();
  expect(isStopped()).toBeVisible();
});

test("before Decaid has answered, nothing says that a shot would stop", async () => {
  await show({ safety: { isOn: undefined } });
  await press("Brewing");
  expect(screen.queryByRole("switch", { name: "Stop if the scale is lost" })).toBeNull();
  expect(screen.getByText("Waiting for Decaid")).toBeVisible();
});

test("the extra time is only there when something stops by itself", async () => {
  const station = await show({ store: { all: { steam: { seconds: 30, flow: 0.8, temperature: 150 } } } });
  await press("Milk and Steam");
  expect(screen.getByText("After 30s of steam, and more after a longer one")).toBeVisible();
  await press("More extra time");
  await pass(SEND_EVERY_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith(
    "steamOptions",
    expect.objectContaining({ extraPart: 6 / 30 }),
  );
  fireEvent.click(screen.getByRole("switch", { name: "Stop automatically" }));
  await pass();
  expect(screen.queryByText("Extra time")).toBeNull();
  expect(screen.getByText("You stop it, at the machine or here")).toBeVisible();
});

const milkCalled = (name: string) => kitchen.milks.now.all.find((milk) => milk.name === name);

test("a milk is changed without making a drink with it", async () => {
  const station = await show();
  await press("Milk and Steam");
  // Whole and Skim.
  expect(screen.getAllByText("To 60°, steam at 160° and 0.8ml/s")).toHaveLength(2);
  await press("Edit Skim");
  await press("Less steam temperature");
  await press("Less steam flow");
  await press("Go back to 0.8ml/s");
  await press("Cancel");
  expect(milkCalled("Skim")?.temperature).toBe(160);
  await press("Edit Skim");
  await press("Less steam temperature");
  await press("More milk temperature");
  await press("Save");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("To 61°, steam at 159° and 0.8ml/s")).toBeVisible();
  await pass(SEND_EVERY_MS);
  expect(station.commands.keep).toHaveBeenLastCalledWith("milks", kitchen.milks.now);
  // The drink is still made with the one that was chosen for it.
  expect(drink.milk.milk.name).toBe("Whole");
});

test("a milk that's added or removed in the settings leaves the drink's own milk alone", async () => {
  await show();
  await press("Milk and Steam");
  await press("Add a milk");
  await press("Soy");
  await press("Add");
  expect(drink.milk.milk.name).toBe("Whole");
  await press("Edit Soy");
  await press("Make it my usual");
  expect(within(screen.getByRole("dialog")).getByText("Your usual")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  await press("Cancel");
  await press("Edit Oat");
  await press("Remove");
  expect(milkCalled("Oat")).toBeUndefined();
});

test("a milk that was just changed is saved before it's calibrated, because it's measured with what's saved", async () => {
  await show();
  await press("Milk and Steam");
  await press("Edit Skim");
  expect(screen.getByRole("button", { name: "Calibrate" })).toBeVisible();
  await press("Less steam temperature");
  await press("Save and calibrate");
  expect(calibrating.milk).toMatchObject({ name: "Skim", temperature: 159 });
});

test("a milk that was calibrated with other steam says so as soon as that's changed", async () => {
  await show();
  kitchen.milks.change((now) => withMilk(now, "whole", { calibratedAt: { flow: 0.8, temperature: 160 } }));
  await press("Milk and Steam");
  await press("Edit Whole");
  expect(screen.getByText("Measured on your machine.")).toBeVisible();
  await press("Less steam temperature");
  expect(screen.getByText("At 160°. The time may be off.")).toBeVisible();
});

test("every unit can be chosen, and only that one changes", async () => {
  const station = await show();
  await press("Display");
  const row = within(screen.getByRole("group", { name: "Water and mugs" }));
  expect(row.getByRole("button", { name: "fl oz" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(row.getByRole("button", { name: "ml" }));
  await press("°F");
  await pass(SEND_EVERY_MS);
  expect(kitchen.preferences.now.units).toEqual({ ...FIRST_UNITS, water: "ml", temperature: "°F" });
  expect(station.commands.keep).toHaveBeenLastCalledWith("preferences", kitchen.preferences.now);
});

test("what's saved about a milk stays in Celsius when it's shown in Fahrenheit", async () => {
  await show();
  kitchen.preferences.change((now) => ({ ...now, units: { ...now.units, temperature: "°F" } }));
  await press("Milk and Steam");
  await press("Edit Whole");
  await press("More milk temperature");
  await press("Save");
  // 140° is 60°C. 141° has no whole degree of Celsius.
  expect(kitchen.milks.now.all.find(({ id }) => id === "whole")?.target).toBe(60.5);
});

test("About has what somebody is asked for when they ask for help, and leaves out what isn't known", async () => {
  const station = await show({
    machine: { info: { model: "DE1Pro", firmware: "1352", serialNumber: "4127" } },
  });
  await press("System");
  for (const fact of [version, "0.9.5", "DE1Pro", "1352", "4127", "192.168.1.24"]) {
    expect(screen.getByText(fact)).toBeVisible();
  }
  station.change({ decaid: { version: undefined, address: undefined } });
  await pass();
  expect(screen.queryByText("0.9.5")).toBeNull();
  expect(screen.queryByText("This tablet")).toBeNull();
});

const toggle = async (name: string) => {
  fireEvent.click(screen.getByRole("switch", { name }));
  await pass(SEND_EVERY_MS);
};
/** The words below its name. */
const about = (name: string) => screen.getByText(name, { selector: "b" }).nextElementSibling;

test("a predictive stop says what higher and lower do, for coffee and for water", async () => {
  const station = await show({ options: { now: { shotAhead: 0.1 } } });
  await press("Brewing");
  expect(about("Predictive stop")).toHaveTextContent(
    "Stops early for coffee that's still falling. Higher stops earlier, lower stops later.",
  );
  await press("Less predictive stop");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changeOptions).toHaveBeenLastCalledWith({ shotAhead: 0 });
  station.change({ options: { now: { shotAhead: 0 } } });
  await pass();
  expect(about("Predictive stop")).toHaveTextContent("Stops when the scale reaches the target. Higher stops earlier.");
  await press("Water");
  expect(about("Predictive stop")).toHaveTextContent("Stops early for water that's still falling.");
  station.change({ options: { now: { weighsWater: false } } });
  await pass();
  expect(screen.queryByText("Predictive stop")).toBeNull();
});

test("a Bengle stops at the weight itself, so there's nothing to predict", async () => {
  await show({ machine: { capabilities: new Set(["stopAtWeight"] as const) } });
  await press("Brewing");
  expect(screen.queryByText("Predictive stop")).toBeNull();
});

test("one that Decaid doesn't take goes back, and only that one says so", async () => {
  const station = await show();
  station.commands.changeOptions.mockResolvedValue({ type: "refused", reason: "no" });
  await press("Brewing");
  await toggle("No zeroing during a shot");
  expect(screen.getByRole("switch", { name: "No zeroing during a shot" })).toHaveAttribute("aria-checked", "false");
  expect(screen.getAllByText("Decaid didn't allow it.")).toHaveLength(1);
  expect(about("No zeroing during a shot")).toHaveTextContent("Decaid didn't allow it.");
});

test("the pause at night is only there when Decaid would do it, and it's the same night as the screensaver's", async () => {
  const station = await show();
  await press("System");
  expect(screen.getByText("80% and charging")).toBeVisible();
  expect(screen.queryByText("Pause charging at night")).toBeNull();
  await press("40–80%");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changeOptions).toHaveBeenLastCalledWith({ charging: "balanced" });
  station.change({ options: { now: { charging: "balanced" } } });
  await press("Sleep and Wake");
  await press("Less bedtime");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changeOptions).toHaveBeenLastCalledWith({ bedtime: 21 * 60 + 45 });
  station.change({ options: { now: { bedtime: 21 * 60 + 45 } } });
  await press("System");
  expect(about("Pause charging at night")).toHaveTextContent("From 9:45 PM to 7:00 AM.");
  await press("Screensaver");
  expect(about("Brightness at night")).toHaveTextContent("From 9:45 PM to 7:00 AM");
});

test("the machine keeps its refill kit and its purge, and they aren't there until it has said", async () => {
  const station = await show();
  await press("Water");
  await press("On");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changeExtras).toHaveBeenLastCalledWith({ refillKit: "on" });
  await press("Milk and Steam");
  await press("Tap again");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changeExtras).toHaveBeenLastCalledWith({ steamPurge: "secondTap" });
  station.change({ machine: { extras: undefined } });
  await pass();
  expect(screen.queryByText("When you stop the steam")).toBeNull();
});

test("newer firmware says how it gets on the machine", async () => {
  await show({ machine: { update: { version: "1360", notes: "Better steam." } } });
  await press("System");
  expect(screen.getByText("You have 1352. It's installed from Decaid's own screens.")).toBeVisible();
  await press("How to install");
  expect(sheet()).toHaveTextContent("Better steam.");
  expect(sheet()).toHaveTextContent("Check stable firmware");
});

const VISUALIZER = {
  id: "visualizer" as PluginId,
  name: "Visualizer upload",
  about: "Uploads shots to Visualizer 1.5. Syncs your edits back.",
  isOn: true,
  settings: [
    { type: "text", key: "Username", label: "Username", about: undefined, first: "" },
    { type: "secret", key: "Password", label: "Password", about: undefined },
    { type: "switch", key: "AutoUpload", label: "Upload by itself", about: undefined, first: true },
    { type: "number", key: "Shortest", label: "Shortest shot", about: "In seconds", first: 5 },
    { type: "choice", key: "Size", label: "Size", about: undefined, choices: ["small", "large"], first: "small" },
  ],
} as const satisfies Plugin;

test("a plugin that's on unfolds, and a tap in it counts at once", async () => {
  const station = await show({ plugins: { all: [VISUALIZER] } });
  station.commands.pluginValues.mockResolvedValue({ Password: true, Shortest: 8 });
  await press("Plugins");
  expect(station.commands.askPlugins).toHaveBeenCalled();
  expect(about("Visualizer upload")).toHaveTextContent(/^Uploads shots to Visualizer 1\.5\.$/);
  expect(station.commands.pluginValues).not.toHaveBeenCalled();
  await press(/^Visualizer upload/);
  expect(screen.getByRole("switch", { name: "Upload by itself" })).toHaveAttribute("aria-checked", "true");
  expect(screen.getByRole("group", { name: "Shortest shot" })).toHaveTextContent("8");
  await press("More shortest shot");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changePlugin).toHaveBeenLastCalledWith("visualizer", { Shortest: 9 });
  await press("large");
  await pass(SEND_EVERY_MS);
  expect(station.commands.changePlugin).toHaveBeenLastCalledWith("visualizer", { Size: "large" });
});

test("what's typed for a plugin is saved with a button, and a password is never shown", async () => {
  const station = await show({ plugins: { all: [VISUALIZER] } });
  station.commands.pluginValues.mockResolvedValue({ Username: "me", Password: true });
  await press("Plugins");
  await press(/^Visualizer upload/);
  const password = screen.getByLabelText("Password");
  expect(password).toHaveAttribute("type", "password");
  expect(password).toHaveAttribute("placeholder", "Saved. Type to replace it.");
  expect(password).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  fireEvent.input(password, { target: { value: "secret" } });
  await pass();
  station.commands.changePlugin.mockResolvedValueOnce({ type: "unreachable" });
  await press("Save");
  expect(password).toHaveValue("secret");
  expect(screen.getByRole("alert")).toHaveTextContent("No answer from Decaid");
  await press("Save");
  // The username is as it was, so it isn't sent.
  expect(station.commands.changePlugin).toHaveBeenLastCalledWith("visualizer", { Password: "secret" });
  expect(password).toHaveValue("");
  fireEvent.input(screen.getByLabelText("Username"), { target: { value: "" } });
  await pass();
  await press("Save");
  expect(station.commands.changePlugin).toHaveBeenLastCalledWith("visualizer", { Username: null });
});

test("a plugin that's off, or has nothing to set, doesn't unfold", async () => {
  const off = { ...VISUALIZER, isOn: false };
  const empty = { ...VISUALIZER, id: "empty" as PluginId, name: "Empty", settings: [] };
  const station = await show({ plugins: { all: [off, empty] } });
  await press("Plugins");
  expect(screen.queryByRole("button", { name: /^(Visualizer|Empty)/ })).toBeNull();
  await toggle("Visualizer upload");
  expect(station.commands.turnPlugin).toHaveBeenLastCalledWith("visualizer", true);
  station.change({ plugins: { all: [VISUALIZER, empty] } });
  await pass();
  expect(screen.getByRole("button", { name: /^Visualizer/ })).toBeVisible();
});

test("paintings only come once somebody asks for them, and one can go", async () => {
  const renew = vi.fn<() => Promise<void>>(async () => {});
  const hide = vi.fn<() => Promise<void>>(async () => {});
  const gatherings: typeof createGatherings = (...all) => {
    const real = createGatherings(...all);
    Object.assign(real.paintings, { renew, hide });
    return real;
  };
  await show({}, 1, gatherings);
  await press("Screensaver");
  await press("Paintings");
  expect(screen.getByText("10 at a time, about 25MB. Then they need no internet")).toBeVisible();
  expect(renew).not.toHaveBeenCalled();
  await press("Get paintings");
  expect(renew).toHaveBeenCalledOnce();
  cleanup();

  const shown = [{ painting: 10481, photo: "a" }];
  await show(
    { store: { all: { paintings: { since: 1, shown }, screensaver: { shows: "paintings" } } } },
    1,
    gatherings,
  );
  await press("Screensaver");
  expect(screen.getByRole("group", { name: "New ones every" })).toBeVisible();
  await press("Heart of the Andes");
  expect(sheet()).toHaveTextContent("Frederic Edwin Church, 1859");
  await press("Don't show again");
  expect(hide).toHaveBeenCalledExactlyOnceWith(10481);
  expect(sheet()).toBeNull();
});

test("a link says whether it works", async () => {
  const station = await show({}, 1, (from, kitchen) =>
    createGatherings(from, kitchen, async () => ({ type: "notAPicture" })),
  );
  await press("Screensaver");
  await press("Link");
  expect(screen.getByRole("button", { name: "Try it" })).toBeDisabled();
  fireEvent.input(screen.getByLabelText("Link", { selector: "input" }), { target: { value: "example.com/album" } });
  await pass();
  await press("Try it");
  await pass();
  expect(screen.getByRole("status")).toHaveTextContent(/^That's not a picture/);
  expect(station.commands.addPhoto).not.toHaveBeenCalled();
});

test("Block at is the machine's own refill level, and Warn at is never below it", async () => {
  const station = await show({ machine: { water: { level: 32, refillLevel: 9 } } });
  station.commands.refillAt.mockImplementation(async (refillLevel) => {
    station.change({ machine: { water: { refillLevel } } });
    return { type: "done" };
  });
  await press("Water");
  const group = (name: string) => within(screen.getByRole("group", { name }));
  expect(group("Warn at").getByText("10mm")).toBeVisible();
  await press("More block at");
  await press("More block at");
  expect(group("Block at").getByText("11mm")).toBeVisible();
  expect(group("Warn at").getByText("11mm")).toBeVisible();
  await pass(SEND_EVERY_MS);
  expect(station.commands.refillAt).toHaveBeenLastCalledWith(11);
  await press("Less warn at");
  expect(group("Warn at").getByText("11mm")).toBeVisible();
});

test("the water list has everything that was made and measured, by name", async () => {
  const measured = { mm: 2, size: 54, times: 3 };
  const lately = ["lungo", "flatWhite", "espresso"];
  await show({
    store: { all: { drinks: { lately }, waterUse: { espresso: measured, flush: { ...measured, size: 3 } } } },
  });
  await press("Water");
  const part = within(screen.getByRole("heading", { name: "Estimated water required" }).closest("section")!);
  // The steam of a Flat White hasn't been measured, and nobody has made a Ristretto.
  expect(part.getAllByRole("listitem").map((row) => row.querySelector("b")?.textContent)).toEqual([
    "Espresso",
    "Flush",
    "Lungo",
  ]);
  expect(part.getByText("Espresso").closest("li")).toHaveTextContent(/^Espressoabout 2mm$/);
});

test("the water list says why it's empty", async () => {
  await show({ store: { all: { drinks: { lately: ["espresso"] } } } });
  await press("Water");
  expect(screen.getByText(/^Nothing measured yet/)).toBeVisible();
});

test("the weather is for a city that somebody finds by its name", async () => {
  await show();
  await press("Screensaver");
  await press("Corners");
  expect(screen.queryByRole("button", { name: "Choose a city" })).toBeNull();
  // The clock only came into this list with the layout.
  expect(screen.getByRole("combobox", { name: "Bottom left" })).toHaveValue("clock");
  choose("Top right", "Weather");
  await pass();
  expect(screen.getByRole("link", { name: "Weather data by Open-Meteo.com" })).toBeVisible();
  await press("Choose a city");
  expect(screen.getByRole("button", { name: "Search" })).toBeDisabled();
  const search = async (city: string) => {
    fireEvent.input(screen.getByLabelText("City"), { target: { value: city } });
    await pass();
    await press("Search");
  };
  find.mockResolvedValueOnce(undefined);
  await search("Berlin");
  expect(sheet()).toHaveTextContent("No answer. Is the tablet on the internet?");
  find.mockResolvedValueOnce([]);
  await search("Brlin");
  expect(sheet()).toHaveTextContent("Nothing found.");
  const berlin = { name: "Berlin", latitude: 44.5, longitude: -71.2 };
  find.mockResolvedValueOnce([
    { ...berlin, latitude: 52.5, where: "Germany" },
    { ...berlin, where: "New Hampshire" },
  ]);
  await search(" Berlin ");
  expect(find).toHaveBeenLastCalledWith("Berlin");
  await press(/New Hampshire$/);
  expect(sheet()).toBeNull();
  expect(kitchen.screensaver.now.weatherPlace).toEqual(berlin);
  expect(screen.getByRole("button", { name: "Berlin" })).toBeVisible();
});

test("the totals wait for all the shots, and are for the time that somebody chooses", async () => {
  const station = await show();
  await press("Totals");
  expect(station.commands.askAllShots).toHaveBeenCalled();
  expect(screen.getByText("Counting the shots…")).toBeVisible();
  const shot = (number: number, madeAt: number): CountedShot => ({
    id: String(number) as ShotId,
    madeAt,
    recipe: { dose: 18, targetYield: 36, grind: "2", temperature: 93 },
    weight: 36,
    seconds: 30,
    rating: NOT_RATED,
    grinder: undefined,
    coffee: { id: undefined, name: "Huila", roaster: "Northside" },
    drink: undefined,
    profileTitle: undefined,
  });
  station.change({ history: { all: [] } });
  await pass();
  expect(screen.getByText("No shots yet")).toBeVisible();
  const before = Array.from({ length: 60 }, (_, day) => shot(day, new Date(2025, 0, 1 + day, 9).getTime()));
  station.change({ history: { all: [...before, shot(99, new Date(2026, 11, 29, 9).getTime())] } });
  await pass();
  const espresso = () => screen.getByRole("region", { name: "Espresso" });
  expect(espresso()).toHaveTextContent("Shots61on 61 days");
  expect(espresso()).toHaveTextContent("Coffee ground1.1kg");
  await press("30 days");
  expect(espresso()).toHaveTextContent("Shots1on 1 day");
  await press("2025");
  expect(espresso()).toHaveTextContent("Shots60on 60 days");
  // Nobody noted a drink with any of them.
  expect(screen.queryByRole("region", { name: "Drinks" })).toBeNull();
});

test("maintenance says how much was made since each cleaning, whatever time is chosen", async () => {
  const FLUSH = "Cleaning/Forward flush";
  const day = (date: number) => new Date(2026, 11, date, 9).getTime();
  const station = await show({
    profiles: {
      forCleaning: [
        { id: "flush" as ProfileId, title: FLUSH, name: "Forward flush", steps: [] } as unknown as SavedProfile,
      ],
    },
    history: {
      all: [20, 25, 28, 29].map((date) => ({
        id: String(date) as ShotId,
        madeAt: day(date),
        recipe: { dose: 18, targetYield: 36, grind: "2", temperature: 93 },
        weight: 36,
        seconds: 30,
        rating: NOT_RATED,
        grinder: { name: "Mazzer Philos", burrs: undefined },
        coffee: undefined,
        drink: undefined,
        profileTitle: undefined,
      })),
    },
  });
  kitchen.cleanings.change((now) => ({ ...now, withDetergent: { [FLUSH]: day(26) } }));
  await press("Totals");
  await press("30 days");
  await press("Maintenance");
  expect(screen.queryByRole("group", { name: "Time" })).toBeNull();
  expect(screen.getByRole("region", { name: "Cleaning" })).toHaveTextContent("Forward Flush 4 days ago 2 shots since");
  expect(screen.getByRole("region", { name: "Ground with" })).toHaveTextContent(
    "Mazzer Philos 72g 4 shots since Dec 20",
  );
  expect(screen.getByRole("region", { name: "Running" })).toHaveTextContent("Espresso2minin 4 shots");
  expect(station.commands.askProfiles).toHaveBeenCalled();
});

test("pictures of bags are off until somebody wants them", async () => {
  const station = await show();
  const pictures = screen.getByRole("switch", { name: "Bag pictures" });
  expect(pictures).not.toBeChecked();
  fireEvent.click(pictures);
  await pass(SEND_EVERY_MS);
  expect(pictures).toBeChecked();
  expect(station.commands.keep).toHaveBeenLastCalledWith("preferences", { units: FIRST_UNITS, bagPictures: true });
});
