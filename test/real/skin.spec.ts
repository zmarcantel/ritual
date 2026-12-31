// Ritual, installed in a real Decaid. The readings are Decaid's own, so this is what tells us that our mock is right.

import { expect, test, type Page } from "@playwright/test";
import { ask, forgetKept, connectSimulatedDevices, hear, LONG, OLD_PHOTO, shotIds } from "./decaid.ts";
import { weightOn } from "./weight-on.ts";
import { DEFAULT_PROFILE } from "../mock/devices/machine.ts";
import type { Profile } from "../../.decaid/rest.ts";
import { WELCOMED_KEY } from "../../src/screens/welcomed.ts";
import type { DeviceInfo, ShotStateEvent } from "../../.decaid/websocket-schemas.ts";

const TARGET = 36;
/** Takes out what Ritual noted, so that the next test begins without it. */
const NO_COFFEE = {
  beanBatchId: null,
  coffeeName: null,
  coffeeRoaster: null,
  extras: { ritual: { coffeeId: null, coffeeName: null } },
};
const NO_GRINDER = { burrsId: null, grinderModel: null, grinderBurrs: null };
const isSettled = () => hear<ShotStateEvent>("ws/v1/machine/shotState", ({ state }) => state === "idle");
/** The top bar, which begins with what the machine is doing. */
const bar = (page: Page) => page.locator("header button[aria-expanded]");
const saver = (page: Page) => page.getByRole("main", { name: "Asleep" });
/** A screensaver that leaves the brightness alone, because on a Mac that would be the screen somebody is using. */
const UNDIMMED = { shows: "photos", layout: "corners", photoTime: 10, brightnessByDay: 100, brightnessAtNight: 100 };
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
/** Goes to Brew and starts a shot, which this machine allows because it has no group head controller. */
async function startShot(page: Page): Promise<void> {
  await press(page, "Next: Brew");
  await press(page, "Start espresso");
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  await page.addInitScript((key) => localStorage.setItem(key, "yes"), WELCOMED_KEY);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // Each time, because Decaid disconnects the scale when the machine goes to sleep, and so that any test can run alone.
  await connectSimulatedDevices();
  await ask("PUT", "/machine/state/idle");
  await isSettled();
  await ask("POST", "/settings", { gatewayMode: "tracking", blockOnNoScale: true });
  // A coffee that an earlier run left there may be gone from the list, and its shots can't be made again.
  // And the profile that a new Decaid has pours so fast in the simulated machine that it's stopped at 29g.
  await ask("PUT", "/workflow", { profile: DEFAULT_PROFILE, context: { ...NO_COFFEE, targetYield: TARGET } });
  await forgetKept();
});
test.afterEach(() => expect(errors).toEqual([]));

test("asks for tracking mode, and switches to it", async ({ page }) => {
  await ask("POST", "/settings", { gatewayMode: "disabled" });
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Switch to tracking");
  await expect(bar(page)).toContainText("Ready");
  expect(await ask("GET", "/settings")).toMatchObject({ gatewayMode: "tracking" });
});

test("a shot is followed, stops at its weight, and is saved", LONG, async ({ page }) => {
  const before = await shotIds();
  await page.goto(process.env.SKIN_URL!);
  await startShot(page);
  await expect(bar(page)).toContainText("Pouring");
  await expect.poll(() => weightOn(page)).toBeGreaterThan(5);
  await expect(bar(page)).toContainText("Ready");
  await isSettled();
  expect(await weightOn(page)).toBeGreaterThan(TARGET / 2);
  expect(await weightOn(page)).toBeLessThan(TARGET * 1.25);
  const added = (await shotIds()).filter((id) => !before.includes(id));
  expect(added).toHaveLength(1);

  // What's said about it is added to what Decaid saved, and takes nothing away.
  await page.getByRole("button", { name: "4 stars", exact: true }).click();
  await press(page, "Sour");
  await expect
    .poll(() => ask("GET", `/shots/${added[0]}`))
    .toMatchObject({
      annotations: {
        enjoyment: 8,
        actualYield: expect.any(Number),
        extras: { ritual: { tastes: ["sour"], seconds: expect.any(Number), drink: { kind: "espresso" } } },
      },
    });

  // It's the first of the earlier drinks, with the chart that Decaid saved.
  await press(page, "Next drink");
  await press(page, "Earlier drinks");
  const earlier = page.getByRole("region", { name: "Earlier drink" });
  await expect(earlier.getByRole("heading", { name: "Espresso" })).toBeVisible();
  await expect(earlier.getByRole("button", { name: "4 stars", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(earlier.getByRole("img").getByText("Weight")).toBeVisible();
  await press(page, "Make it again");
  await expect(page.getByRole("button", { name: "Next: Brew", exact: true })).toBeVisible();
});

test(
  "an espresso that starts while the milk waits is stopped and not saved, and can be brewed after all",
  LONG,
  async ({ page }) => {
    await page.goto(process.env.SKIN_URL!);
    await page.getByRole("button", { name: /^Drink: / }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^Flat White(?! is)/ })
      .click();
    await startShot(page);
    await press(page, "Next: Milk");
    await isSettled();
    const before = await shotIds();
    await ask("PUT", "/machine/state/espresso");
    const popup = page.getByRole("dialog", { name: "Espresso stopped" });
    await expect(popup).toContainText("its espresso is still on the scale");
    await expect(bar(page)).toContainText("Ready");
    await isSettled();
    expect(await shotIds()).toEqual(before);
    // This machine starts from the screen.
    await press(page, "Brew it");
    await expect(bar(page)).toContainText("Pouring");
    await expect(popup).toHaveCount(0);
    await press(page, "Stop");
    await isSettled();
  },
);

test("a shot can be stopped, and the scale tared", LONG, async ({ page }) => {
  await page.goto(process.env.SKIN_URL!);
  await startShot(page);
  // Until then, the scale has the weight of the shot before.
  await expect(bar(page)).toContainText("Pouring");
  await expect.poll(() => weightOn(page)).toBeLessThan(1);
  await expect.poll(() => weightOn(page)).toBeGreaterThan(3);
  await press(page, "Stop");
  await expect(bar(page)).toContainText("Ready");
  await isSettled();
  expect(await weightOn(page)).toBeLessThan(TARGET * 0.75);
  // Where the leaf for a tea is weighed.
  await press(page, "Hot Water");
  await page.getByRole("button", { name: /^Green Tea/ }).click();
  await press(page, "All settings");
  await press(page, "Loose");
  await press(page, "Done");
  await press(page, "Zero");
  await expect.poll(() => weightOn(page)).toBeLessThan(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the machine sleeps and wakes up, and the scale with it", async ({ page }) => {
  await ask("POST", "/store/ritual/screensaver", UNDIMMED);
  await page.goto(process.env.SKIN_URL!);
  // Before that, neither Decaid nor Ritual has seen it awake. Then it doesn't go to sleep for them: it was asleep all along.
  await expect(bar(page)).toContainText("Ready");
  await press(page, "Put the machine to sleep");
  await expect(saver(page)).toBeVisible();
  // From Decaid, because the screensaver covers what Ritual says about it.
  const isScaleOn = async () =>
    (await ask<DeviceInfo[]>("GET", "/devices")).some(({ id, state }) => id === "MockScale" && state === "connected");
  await expect.poll(isScaleOn).toBe(false);
  await saver(page).dblclick({ position: { x: 300, y: 100 } });
  await expect(saver(page)).toHaveCount(0);
  await expect(bar(page)).toContainText("Ready");
  await expect.poll(() => weightOn(page)).not.toBeNaN();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a scale that's gone is brought back", async ({ page }) => {
  await page.goto(process.env.SKIN_URL!);
  await expect(bar(page)).toContainText("Ready");
  await ask("PUT", "/devices/disconnect", { deviceId: "MockScale" });
  await page.getByRole("button", { expanded: false }).click();
  const panel = page.getByRole("dialog", { name: "Machine and devices" });
  await press(page, "Reconnect");
  await expect(panel.getByRole("button", { name: /Reconnect|Looking/ })).toHaveCount(0);
  await expect(panel).not.toContainText("Unavailable");
  await expect(panel).toContainText("Serial number");
});

test(
  "a shot that starts while the last one is settling is stopped, because Decaid misses it",
  LONG,
  async ({ page }) => {
    const before = await shotIds();
    await page.goto(process.env.SKIN_URL!);
    await startShot(page);
    await hear<ShotStateEvent>("ws/v1/machine/shotState", ({ state }) => state === "stopping");
    // As a tap on the group head would.
    await ask("PUT", "/machine/state/espresso");
    await isSettled();
    await expect(bar(page)).toContainText("Ready");
    expect(await weightOn(page)).toBeLessThan(TARGET * 1.5);
    expect(await shotIds()).toHaveLength(before.length + 1);
  },
);

test("a profile that's chosen is what Decaid brews with, at the temperature that's set", async ({ page }) => {
  const before = await ask<object>("GET", "/workflow");
  try {
    await page.goto(process.env.SKIN_URL!);
    await page.getByRole("button", { name: /^Profile:/ }).click();
    const sheet = page.getByRole("dialog", { name: "Profile" });
    await sheet.getByRole("button", { name: /^D-Flow/ }).click();
    await sheet.getByRole("button", { name: /^default/ }).click();
    await press(page, "Use this profile");
    await expect(sheet).toHaveCount(0);
    const temperatures = async () => {
      const { profile } = (await ask("GET", "/workflow")) as { profile: Profile };
      expect(profile.title).toMatch(/^D-Flow/);
      return profile.steps.map(({ temperature }) => temperature);
    };
    const [first, ...others] = await temperatures();
    await page.getByRole("button", { name: /^Temperature: / }).click();
    await press(page, "Less temperature");
    await expect.poll(async () => (await temperatures())[0]).toBe(first! - 0.5);
    expect((await temperatures()).slice(1)).toEqual(others.map((temperature) => temperature - 0.5));
  } finally {
    // The simulated machine never gets past this one's soak, so the next shot would have nothing in the cup.
    await ask("PUT", "/workflow", before);
  }
});

test("a cleaning runs without a scale, and the recipe comes back", LONG, async ({ page }) => {
  test.setTimeout(300_000);
  const inDecaid = async () => {
    const { profile, context } = (await ask("GET", "/workflow")) as {
      profile: Profile;
      context: { targetYield?: number };
    };
    return { title: profile.title, steps: profile.steps, targetYield: context.targetYield };
  };
  const recipe = await inDecaid();
  const before = await shotIds();
  await page.goto(process.env.SKIN_URL!);
  await expect(bar(page)).toContainText("Ready");
  await ask("PUT", "/devices/disconnect", { deviceId: "MockScale" });
  await press(page, "Clean");
  // All three that Ritual has instructions for.
  await expect(page.getByRole("button", { name: /^Forward Flush ×5/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Spring Clean/ })).toBeVisible();
  await page.getByRole("button", { name: /^Forward Flush\s*(Not|Last)/ }).click();
  await press(page, "Next: Run");
  await press(page, "Start cleaning");
  await expect(bar(page)).toContainText("Cleaning");
  await expect(page.getByText("3s", { exact: true })).toBeVisible();
  await press(page, "Stop");
  await expect(page.getByText("There may still be detergent inside.")).toBeVisible();
  expect((await inDecaid()).targetYield).toBe(0);
  await press(page, "Next: Water Only");
  await press(page, "Start cleaning");
  await expect(page.getByText("Your recipe is loaded again.")).toBeVisible({ timeout: 120_000 });
  expect(await inDecaid()).toEqual(recipe);
  expect(await shotIds()).toEqual(before);
  await press(page, "Done");
  await expect(page.getByRole("button", { name: /^Forward Flush\s*Last done today/ })).toBeVisible();
});

test("a grinder is saved whole, goes with the shots, and can be read by other skins", async ({ page }) => {
  type Record = { id: string; model: string };
  const before = (await ask<Record[]>("GET", "/grinders?includeArchived=true")).map(({ id }) => id);
  const added = async () => (await ask<Record[]>("GET", "/grinders")).filter(({ id }) => !before.includes(id));
  try {
    await page.goto(process.env.SKIN_URL!);
    await expect(bar(page)).toContainText("Ready");
    await bar(page).click();
    const change = page.getByRole("button", { name: "Change", exact: true });
    // With other grinders there's a list first.
    if (before.length > 0 && (await change.isVisible())) await change.click();
    await press(page, "Add a grinder");
    await page.getByLabel("Brand", { exact: true }).fill("Ritual");
    await page.getByLabel("Model", { exact: true }).fill("Test");
    await page.getByLabel("Size (mm)", { exact: true }).fill("63");
    await press(page, "Conical");
    await press(page, "Add");
    const row = page.getByRole("button", { name: /^Ritual Test/ });
    await row.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await added()).toMatchObject([
      {
        model: "Ritual Test",
        burrSize: 63,
        burrType: "conical",
        settingSmallStep: 0.1,
        extras: { ritual: { brand: "Ritual", model: "Test" } },
      },
    ]);
    await expect
      .poll(() => ask("GET", "/workflow"))
      .toMatchObject({ context: { grinderModel: "Ritual Test", grinderBurrs: "63mm conical" } });

    // What another skin changes is noticed, and can be settled.
    const [{ id }] = (await added()) as [Record];
    await ask("PUT", `/grinders/${id}`, { burrSize: 64 });
    await page.reload();
    await press(page, "Use 64mm");
    await expect(page.getByText("Another app changed")).toHaveCount(0);
    expect(await added()).toMatchObject([{ burrSize: 64, extras: { ritual: { burrs: [{ size: 64 }] } } }]);
  } finally {
    for (const { id } of await added()) await ask("DELETE", `/grinders/${id}`);
    const none = { grinderId: null, grinderModel: null, grinderBurrs: null, extras: { ritual: NO_GRINDER } };
    await ask("PUT", "/workflow", { context: none });
  }
});

test("a shot takes its dose out of the bag once, with DYE2 and without it", LONG, async ({ page }) => {
  const DYE2 = "dye2.reaplugin";
  const turn = (how: "enable" | "disable") => ask("POST", `/plugins/${DYE2}/${how}`);
  // Somebody may have turned it off in this Decaid.
  const plugins = await ask<{ id: string; autoLoad: boolean }[]>("GET", "/plugins");
  const wasOn = plugins.find(({ id }) => id === DYE2)!.autoLoad;
  const { id } = await ask<{ id: string }>("POST", "/beans", { roaster: "Ritual", name: "Test coffee" });
  const bag = await ask<{ id: string }>("POST", `/beans/${id}/batches`, { weight: 250 });
  const left = async () => (await ask<{ weightRemaining: number }>("GET", `/bean-batches/${bag.id}`)).weightRemaining;
  /** After a shot, once everybody who counts has had the time to. */
  async function leftAfterShot(before: number): Promise<number> {
    await startShot(page);
    await expect(bar(page)).toContainText("Pouring");
    await expect.poll(() => weightOn(page)).toBeLessThan(1);
    await expect.poll(() => weightOn(page)).toBeGreaterThan(5);
    await press(page, "Stop");
    await isSettled();
    await expect.poll(left).toBeLessThan(before);
    await page.waitForTimeout(3000);
    return left();
  }
  try {
    await turn("enable");
    await ask("PUT", "/workflow", { context: { targetDoseWeight: 18 } });
    await page.goto(process.env.SKIN_URL!);
    await page.getByRole("button", { name: /^Coffee:/ }).click();
    await page.getByRole("button", { name: /^Test coffee/ }).click();
    await expect.poll(() => ask("GET", "/workflow")).toMatchObject({ context: { beanBatchId: bag.id } });
    expect(await leftAfterShot(250)).toBe(232);
    await turn("disable");
    await press(page, "Brew again");
    expect(await leftAfterShot(232)).toBe(214);
  } finally {
    await turn(wasOn ? "enable" : "disable");
    await ask("DELETE", `/beans/${id}`);
    await ask("PUT", "/workflow", { context: NO_COFFEE });
  }
});

test("what's typed about the beans is kept, and what's emptied is gone", async ({ page }) => {
  const names = { roaster: "Ritual", name: "Test beans" };
  const known = { variety: ["Caturra", "Castillo"], altitude: [1500, 1800], notes: "Cherry" };
  const { id } = await ask<{ id: string }>("POST", "/beans", { ...names, ...known });
  const bag = await ask<{ id: string }>("POST", `/beans/${id}/batches`, { weight: 250 });
  const edit = (which: number) =>
    page.getByRole("region", { name: names.name }).getByRole("button", { name: "Edit" }).nth(which).click();
  try {
    await page.goto(process.env.SKIN_URL!);
    await press(page, "Coffee");
    await page
      .getByRole("button", { name: /Test beans/ })
      .first()
      .click();
    await edit(0);
    await press(page, "More about the beans");
    await page.getByLabel("Region").fill("Huila");
    await page.getByLabel("Notes").fill("");
    await press(page, "Save");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const bean = await ask<Record<string, unknown>>("GET", `/beans/${id}`);
    expect(bean).toMatchObject({ region: "Huila", variety: known.variety, altitude: known.altitude });
    expect(bean.notes ?? null).toBeNull();
    await edit(1);
    await page.getByLabel("Roast level").fill("medium-light");
    await press(page, "Save");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await ask("GET", `/bean-batches/${bag.id}`)).toMatchObject({ roastLevel: "medium-light", weight: 250 });
  } finally {
    await ask("DELETE", `/beans/${id}`);
  }
});

test("a photo from before a restart and a new installation is on the screensaver, and a double tap ends it", async ({
  page,
}) => {
  await ask("POST", "/store/ritual/screensaver", UNDIMMED);
  await page.goto(process.env.SKIN_URL!);
  await expect(bar(page)).toContainText("Ready");
  await press(page, "Settings");
  await press(page, "Screensaver");
  await expect(page.locator(`button[aria-label^="Photo"] img[src="${OLD_PHOTO.picture}"]`)).toHaveCount(1);
  await press(page, "Done");
  await press(page, "Put the machine to sleep");
  await expect(saver(page).locator("img")).toBeVisible();
  await saver(page).dblclick({ position: { x: 300, y: 100 } });
  await expect(saver(page)).toHaveCount(0);
  await expect(bar(page)).toContainText("Ready");
});

test("a wake-up time is one of Decaid's own", async ({ page }) => {
  interface Schedule {
    readonly id: string;
  }
  const schedules = () => ask<Schedule[]>("GET", "/presence/schedules");
  const before = (await schedules()).map(({ id }) => id);
  const added = async () => (await schedules()).filter(({ id }) => !before.includes(id));
  try {
    await page.goto(process.env.SKIN_URL!);
    await expect(bar(page)).toContainText("Ready");
    await press(page, "Settings");
    await press(page, "Sleep and Wake");
    await press(page, "Add a wake-up time");
    await press(page, "Save");
    await expect
      .poll(added)
      .toMatchObject([{ time: "06:30", daysOfWeek: [1, 2, 3, 4, 5], enabled: true, keepAwakeFor: 60 }]);
    await page.getByRole("button", { name: /^6:30/ }).last().click();
    await press(page, "Remove");
    await expect.poll(added).toEqual([]);
  } finally {
    for (const { id } of await added()) await ask("DELETE", `/presence/schedules/${id}`);
  }
});

test("what's set about the scale, the night and the machine is what Decaid has", async ({ page }) => {
  const was = await ask<Record<string, unknown>>("GET", "/settings");
  const before = {
    blockTareDuringShot: was.blockTareDuringShot,
    weightFlowMultiplier: was.weightFlowMultiplier,
    nightModeSleepTime: was.nightModeSleepTime,
  };
  try {
    await ask("POST", "/settings", { blockTareDuringShot: false, weightFlowMultiplier: 1, nightModeSleepTime: 1320 });
    await page.goto(process.env.SKIN_URL!);
    await press(page, "Settings");
    await press(page, "Brewing");
    await page.getByRole("switch", { name: "No zeroing during a shot" }).click();
    await press(page, "More predictive stop");
    await press(page, "Sleep and Wake");
    await press(page, "Less bedtime");
    await expect
      .poll(() => ask("GET", "/settings"))
      .toMatchObject({ blockTareDuringShot: true, weightFlowMultiplier: 1.1, nightModeSleepTime: 1305 });
    await press(page, "Milk and Steam");
    await press(page, "Tap again");
    await expect.poll(() => ask("GET", "/machine/settings")).toMatchObject({ steamPurgeMode: 1 });
    await press(page, "Purge at once");
    await expect.poll(() => ask("GET", "/machine/settings")).toMatchObject({ steamPurgeMode: 0 });
    await press(page, "Water");
    await press(page, "On");
    await expect.poll(() => ask("GET", "/machine/settings/advanced")).toMatchObject({ refillKitSetting: 1 });
    await press(page, "Auto");
    await expect.poll(() => ask("GET", "/machine/settings/advanced")).toMatchObject({ refillKitSetting: 2 });
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    await ask("POST", "/settings", before);
  }
});

test("a plugin is turned on and set", async ({ page }) => {
  const plugin = "/plugins/time-to-ready.reaplugin";
  const isLoaded = async () =>
    (await ask<{ id: string; loaded: boolean }[]>("GET", "/plugins")).find(({ id }) => plugin.endsWith(id))?.loaded;
  const wasOn = await isLoaded();
  const { Stabilisation = null } = await ask<{ Stabilisation?: number | null }>("GET", `${plugin}/settings`);
  await ask("POST", `${plugin}/disable`);
  try {
    await page.goto(process.env.SKIN_URL!);
    await press(page, "Settings");
    await press(page, "Plugins");
    await page.getByRole("switch", { name: "Time To Ready" }).click();
    await expect.poll(isLoaded).toBe(true);
    await page.getByRole("button", { name: /^Time To Ready/ }).click();
    await page
      .getByRole("button", { name: /^More / })
      .first()
      .click();
    await expect
      .poll(() => ask("GET", `${plugin}/settings`))
      .toMatchObject({ Stabilisation: (Stabilisation ?? 0) + 1 });
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    await ask("POST", `${plugin}/settings`, { Stabilisation });
    await ask("POST", `${plugin}/${wasOn ? "enable" : "disable"}`);
  }
});
