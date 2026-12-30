// What's on the pages in moments that a normal shot doesn't have. The browser tests go through a whole one.

import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { CalibratingContext, createCalibrating } from "../drink/calibrating.ts";
import { CleaningContext, createCleaning } from "../drink/cleaning.ts";
import { createDrink, DrinkContext } from "../drink/drink.ts";
import { createPlainSteam } from "../drink/adjusted.ts";
import { createHotWater } from "../drink/hot-water.ts";
import { createSteeping } from "../drink/steeping.ts";
import { createTank, TankContext } from "../drink/tank.ts";
import { createSharing, SharingContext } from "../drink/sharing.ts";
import { createShelf, ShelfContext } from "../drink/shelf.ts";
import { createTasting, TastingContext } from "../drink/tasting.ts";
import { createUnsaved, UnsavedContext } from "../drink/unsaved.ts";
import { createUnits, UnitsContext } from "../components/units.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { PageWidthContext } from "../shell/page-width.ts";
import { StationContext } from "../station/context.ts";
import type { Device } from "../station/devices.ts";
import type { ProfileId, SavedProfile } from "../station/profiles.ts";
import type { ShotId } from "../station/history.ts";
import type { Shot } from "../station/shots.ts";
import { BrewTab } from "./BrewTab.tsx";
import { DrinksTab } from "./DrinksTab.tsx";
import { recentProfiles } from "./recent-profiles.ts";
import { Welcome } from "./Welcome.tsx";

afterEach(() => localStorage.clear());

function show(Page: typeof DrinksTab, ...change: Parameters<typeof createFakeStation>) {
  const station = createFakeStation(...change);
  render(() => {
    const kitchen = createKitchen(station);
    const drink = createDrink(station, kitchen);
    const shelf = createShelf(station, kitchen, drink);
    const tasting = createTasting(station, kitchen, shelf, drink);
    const hotWater = createHotWater(
      station,
      kitchen,
      createSteeping(() => {}),
    );
    const tank = createTank(station, kitchen, shelf, drink, createPlainSteam(kitchen), hotWater);
    return (
      <StationContext value={station}>
        <KitchenContext value={kitchen}>
          <UnitsContext value={createUnits(() => kitchen.preferences.now.units)}>
            <CleaningContext value={createCleaning(station, kitchen)}>
              <CalibratingContext value={createCalibrating(station, kitchen)}>
                <DrinkContext value={drink}>
                  <ShelfContext value={shelf}>
                    <TastingContext value={tasting}>
                      <SharingContext value={createSharing(station, kitchen, shelf, drink)}>
                        <UnsavedContext value={createUnsaved(kitchen, drink, tasting)}>
                          <PageWidthContext value={() => 861}>
                            <TankContext value={tank}>
                              <Page />
                            </TankContext>
                          </PageWidthContext>
                        </UnsavedContext>
                      </SharingContext>
                    </TastingContext>
                  </ShelfContext>
                </DrinkContext>
              </CalibratingContext>
            </CleaningContext>
          </UnitsContext>
        </KitchenContext>
      </StationContext>
    );
  });
  return station;
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
function press(name: string | RegExp) {
  fireEvent.click(button(name));
  flush();
}
/** Lets a command get its answer. */
async function answered() {
  await new Promise((resolve) => setImmediate(resolve));
  flush();
}
const SCALE = {
  id: "cup",
  name: "Lunar",
  type: "scale",
  state: "disconnected",
  isShotScale: false,
} as unknown as Device;
const SHOT: Shot = {
  id: "shot-1" as ShotId,
  number: 1,
  phase: "over",
  seconds: 12,
  weight: 7.6,
  targetYield: 36,
  recipe: { dose: 18, targetYield: 36, grind: "2.4", temperature: 93 },
  samples: [],
};

test("without a scale nothing can be started, and it can be brought back from here", async () => {
  const station = show(DrinksTab, { scale: undefined, devices: [SCALE] });
  // There's nothing to weigh with, so the band only says how much it should be.
  const [dose] = document.querySelectorAll("[data-filling]");
  expect(dose).toHaveTextContent("18g");
  expect(dose).not.toHaveTextContent(/to go|Zero/);
  press("Next: Brew");
  expect(screen.queryByText(/on the group head/)).toBeNull();
  station.commands.reconnect.mockResolvedValue({ type: "notFound" });
  press("Reconnect");
  expect(station.commands.reconnect).toHaveBeenCalledExactlyOnceWith("cup");
  expect(await screen.findByText("Not found. Turn the scale on and try again.")).toBeVisible();
});

test("while the switch is off, Brew keeps saying so", () => {
  const station = show(DrinksTab, { safety: { isOn: false } });
  press("Next: Brew");
  expect(screen.getByText("Without a scale, a shot won't stop by itself.")).toBeVisible();
  press("Stop it anyway");
  expect(station.commands.turnSafety).toHaveBeenCalledExactlyOnceWith(true);
});

test("a cold machine says how warm it is, and of what", () => {
  const heating = { state: { type: "heating" }, groupTemperature: 86.3, targetGroupTemperature: 93 } as const;
  show(BrewTab, { machine: { readings: heating } });
  expect(screen.getByText("Heating, 86° of 93°")).toBeVisible();
});

test("a machine that can be started from the screen has a button for it", () => {
  const station = show(BrewTab, { machine: { starting: { type: "fromScreen" } } });
  press("Start espresso");
  expect(station.commands.start).toHaveBeenCalledExactlyOnceWith("espresso");
});

test("a shot that Ritual stopped says why", () => {
  const station = show(DrinksTab, { guard: { stopped: "lastShotSettling" } });
  press("Next: Brew");
  expect(screen.getByText(/the last shot was still settling/)).toBeVisible();
  station.change({ guard: { stopped: "scaleLost" }, shots: { latest: SHOT } });
  expect(screen.getByRole("heading", { name: "Stopped at 7.6g of 36g" })).toBeVisible();
  expect(screen.getByText(/^The scale stopped responding/)).toBeVisible();
});

test("a shot whose coffee didn't land on the scale says so, while it pours and afterward", () => {
  const station = show(DrinksTab);
  const pouring = { type: "espresso", phase: "pouring" } as const;
  station.change({
    machine: { readings: { state: pouring } },
    guard: { cup: "missing" },
    shots: { latest: { ...SHOT, phase: "pouring", weight: 0.2 } },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("The weight isn't going up. Stopping at about 36g.");
  station.change({ guard: { cup: "lifted" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Cup off the scale. Stopping at about 36g.");
  station.change({
    machine: { readings: { state: { type: "ready" } } },
    guard: { stopped: "byWater" },
    shots: { latest: { ...SHOT, weight: 20.4 } },
  });
  expect(screen.getByRole("heading", { name: "The cup left the scale at 20.4g" })).toBeVisible();
  expect(screen.getByText(/^Stopped at about 36g, by the water/)).toBeVisible();
  station.change({ guard: { cup: "missing" } });
  expect(screen.getByRole("heading", { name: "The weight didn't go up" })).toBeVisible();
});

test("when the machine is lost while it pours, whoever stands beside it says when it's finished", () => {
  const station = show(DrinksTab);
  station.change({ machine: undefined, shots: { latest: { ...SHOT, phase: "unseen", weight: 14.3 } } });
  expect(screen.getByRole("alert")).toHaveTextContent("Lost the machine. Stop it there at 36g.");
  expect(screen.queryByText(/^Stopped at/)).toBeNull();
  station.change({ shots: { latest: { ...SHOT, phase: "unseen", weight: 37.1 } } });
  press("It's finished");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("37.1")).toBeVisible();
});

test("a good shot with a silent moment says that the scale may need a charge", () => {
  const station = show(DrinksTab);
  station.change({ guard: { isScaleFlaky: true }, shots: { latest: { ...SHOT, weight: 36.3 } } });
  expect(screen.getByText(/Weak battery/)).toBeVisible();
  expect(screen.getByText("1:2")).toBeVisible();
});

test("the grind can be typed, with a comma too, and an empty one changes nothing", () => {
  const station = show(DrinksTab, { machine: { recipe: { grind: undefined } } });
  const field = screen.getByRole("textbox", { name: "Grind" });
  const type = (text: string) => {
    fireEvent.focus(field);
    fireEvent.input(field, { target: { value: text } });
    fireEvent.blur(field);
    flush();
  };
  type("2,4");
  expect(field).toHaveValue("2.4");
  type(" ");
  expect(field).toHaveValue("2.4");
  fireEvent.keyDown(screen.getByRole("slider", { name: "Grinder's dial" }), { key: "ArrowRight" });
  flush();
  expect(field).toHaveValue("2.5");
  expect(station.commands.changeRecipe).not.toHaveBeenCalled();
});

const profile = (title: string, folder?: string): SavedProfile => ({
  id: title as ProfileId,
  title: folder ? `${folder} / ${title}` : title,
  folder,
  name: title,
  author: "Somebody",
  notes: undefined,
  temperature: 90,
  targetYield: 40,
  steps: [{ controls: "pressure", target: 9, isGradual: false, seconds: 30, canEndEarly: false }],
});
function openProfiles(count = 0) {
  const others = Array.from({ length: count }, (_, i) => profile(`Other ${i}`));
  const all = [profile("Dark", "Lever"), profile("A profile"), ...others];
  const station = show(DrinksTab, { profiles: { all } });
  press(/^Profile:/);
  return { station, sheet: within(screen.getByRole("dialog", { name: "Profile" })) };
}

test("the profile in use is looked at first, and folders are closed", () => {
  const { station, sheet } = openProfiles();
  expect(station.commands.askProfiles).toHaveBeenCalledOnce();
  expect(sheet.getByRole("article", { name: "A profile" })).toBeVisible();
  expect(within(sheet.getByRole("region", { name: "Used lately" })).getByText("A profile")).toBeVisible();
  expect(sheet.queryByText("Dark")).toBeNull();
  press(/^Lever/);
  expect(sheet.getByText("Dark")).toBeVisible();
});

test("search finds what's in a closed folder, and a chosen one is remembered", async () => {
  const { station, sheet } = openProfiles();
  fireEvent.input(sheet.getByRole("textbox"), { target: { value: "dark" } });
  flush();
  expect(sheet.queryByRole("region", { name: "All" })).toBeNull();
  press(/^Lever \/ Dark/);
  press("Use this profile");
  await answered();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(station.commands.useProfile).toHaveBeenCalledExactlyOnceWith("Dark");
  expect(recentProfiles()).toEqual(["Dark"]);
});

test("one that Decaid refuses leaves the sheet open", async () => {
  const { station, sheet } = openProfiles();
  station.commands.useProfile.mockResolvedValue({ type: "unreachable" });
  press("Use this profile");
  expect(await sheet.findByRole("alert")).toHaveTextContent("No answer from Decaid.");
  expect(recentProfiles()).toEqual([]);
});

test("first-time setup only goes on in tracking mode, and leaves the switch as chosen", async () => {
  let isDone = false;
  const scale = { ...SCALE, state: "connected", isShotScale: true } as Device;
  const station = createFakeStation({
    connection: { type: "wrongMode", mode: "disabled" },
    devices: [scale],
    safety: { isOn: false },
  });
  render(() => (
    <StationContext value={station}>
      <Welcome onDone={() => (isDone = true)} />
    </StationContext>
  ));
  expect(screen.getByText("Lunar")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Make a coffee" })).toBeNull();
  press("Turn on");
  expect(station.commands.switchToTracking).toHaveBeenCalledOnce();
  station.change({ connection: { type: "ready" } });
  // It doesn't go on without the switch.
  station.commands.turnSafety.mockResolvedValueOnce({ type: "unreachable" });
  press("Make a coffee");
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(isDone).toBe(false);
  press("Make a coffee");
  await answered();
  expect(isDone).toBe(true);
  expect(station.commands.turnSafety).toHaveBeenLastCalledWith(true);
});

function chooseDrink(name: string): void {
  fireEvent.click(screen.getByRole("button", { name: /^Drink: / }));
  flush();
  // All of them are in the list, whatever is above it.
  fireEvent.click(screen.getAllByRole("button", { name: new RegExp(`^${name}`) }).at(-2)!);
  flush();
}

test("without a scale, milk is still steamed by time", () => {
  const station = show(DrinksTab, { scale: undefined, devices: [SCALE] });
  chooseDrink("Hot Chocolate");
  press("Next: Milk");
  expect(screen.getByRole("heading", { name: "Pour the milk" })).toBeVisible();
  // A pitcher has lines for a volume, and nobody could weigh it.
  expect(screen.getAllByText("by eye, or by the pitcher's lines")[0]!.parentElement).toHaveTextContent(/\d fl oz/);
  press("Poured");
  expect(screen.getByRole("heading", { name: /Steam on the group head$/ })).toBeVisible();
  press("Not poured yet");
  press("Reconnect");
  expect(station.commands.reconnect).toHaveBeenCalledExactlyOnceWith("cup");
});

test("milk that isn't weighed has only its time", () => {
  show(DrinksTab, { store: { all: { steamOptions: { weighsMilk: false } } } });
  chooseDrink("Hot Chocolate");
  press("Next: Milk");
  expect(screen.queryByRole("button", { name: "Reconnect" })).toBeNull();
  press("Poured");
  expect(screen.getByText("Stops by itself at 44s")).toBeVisible();
  press("Fine-tuning");
  expect(screen.queryByRole("switch", { name: "More milk, more time" })).toBeNull();
});

test("two milks can't have the same name, and a usual one can't be removed", () => {
  show(DrinksTab);
  chooseDrink("Flat White");
  press("Milk: Whole. Change");
  press("Add a milk");
  fireEvent.input(screen.getByLabelText(/^Name/), { target: { value: " oat " } });
  flush();
  expect(screen.getByRole("alert")).toHaveTextContent("There's already one with this name.");
  expect(button("Add")).toBeDisabled();
  press("Back");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]!);
  flush();
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  press("Back");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[2]!);
  flush();
  press("Remove");
  expect(screen.queryByText("Oat")).toBeNull();
});
