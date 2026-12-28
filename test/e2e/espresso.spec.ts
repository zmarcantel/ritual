// Making an espresso, step by step, on each tablet.

import { grams } from "../mock/server/units.ts";
import { PROFILES } from "../mock/devices/profiles.ts";
import { attach, cutOff, expect, test } from "./fixtures.ts";

test("from the beans to the summary, and another one", async ({ page, tablet }, info) => {
  const { machine, scale, workflow, shots } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await attach(page, info, "setup");
  expect(await cutOff(page)).toEqual([]);

  // A cup, zeroed, and the beans.
  await page.getByLabel("Grind", { exact: true }).locator("visible=true").last().fill("2.4");
  await page.keyboard.press("Enter");
  scale.service.state.load = grams(12.3);
  await tablet.reach(async () => (await tablet.weight()) === 12.3);
  await page.getByRole("button", { name: "Less dose" }).tap();
  await attach(page, info, "setup, weighing");
  scale.service.state.load = grams(18);
  await tablet.reach(async () => (await tablet.weight()) === 18);
  expect(await cutOff(page)).toEqual([]);
  // Green, yellow and red.
  for (const [weight, fit] of [
    [17.9, "right"],
    [18.1, "over"],
    [19.4, "tooFar"],
  ] as const) {
    scale.service.state.load = grams(weight);
    await tablet.reach(async () => (await tablet.weight()) === weight);
    await expect(page.locator(`[data-fit="${fit}"]`)).toBeVisible();
    await attach(page, info, `setup, dose ${fit}`);
  }
  scale.service.state.load = grams(18);

  // The beans go into the grinder, with the cup that was zeroed.
  scale.service.tare();
  scale.service.state.load = grams(-97.8);
  await tablet.reachText("Scale −115.8g");
  await attach(page, info, "setup, cup taken off");
  await tablet.press("Next: Brew");
  await expect(page.getByRole("main").getByText("115.8")).toHaveCount(0);
  await attach(page, info, "brew, cup taken off");
  expect(await cutOff(page)).toEqual([]);
  // Anywhere in the ring will do.
  const zero = page.getByRole("button", { name: "Zero", exact: true });
  expect((await zero.boundingBox())!.width).toBeGreaterThan(100);
  await zero.tap();
  await tablet.reach(async () => (await tablet.weight()) === 0);
  await tablet.reach(async () => (await tablet.weight()) === 0);
  await page.getByRole("button", { name: "More yield" }).tap();
  await tablet.reachMock(() => workflow.service.state.current.context.targetYield === 37);
  await attach(page, info, "brew");
  expect(await cutOff(page)).toEqual([]);

  machine.service.tapGroupHead("espresso");
  await tablet.reach(async () => (await tablet.weight()) > 15);
  await attach(page, info, "pouring");
  expect(await cutOff(page)).toEqual([]);
  await tablet.reachStatus("Settling");
  await attach(page, info, "settling");
  await tablet.reachText("Another Espresso");
  await attach(page, info, "summary");
  expect(await cutOff(page)).toEqual([]);

  // A flush from the group head comes back to the summary.
  machine.service.tapGroupHead("flush");
  await tablet.reachStatus("Flushing");
  await tablet.reachText("Another Espresso");

  await tablet.press("Another Espresso");
  await tablet.press("Next: Brew");
  await expect(page.getByText(/^Last shot: 3\d/)).toBeVisible();
  // Decaid misses a shot that starts right as the last one ends, and Ritual would stop it.
  await tablet.reach(async () => shots.service.state.shot === undefined);
  machine.service.tapGroupHead("espresso");
  // The last cup is still on the scale, until Decaid zeroes it.
  await tablet.reach(async () => (await tablet.weight()) < 1);
  await tablet.reach(async () => (await tablet.weight()) > 10);
  await attach(page, info, "pouring, with the last one behind it");
  await tablet.stop();
  await tablet.reachText("Brew again");
  await attach(page, info, "stopped early");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Brew again");
  await expect(page.getByText("Knock out the old puck.")).toBeVisible();

  await tablet.press("Brew");
  await attach(page, info, "the Brew tab");
  expect(await cutOff(page)).toEqual([]);
});

test("a profile is chosen from a folder", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await page.getByRole("button", { name: /^Profile:/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Profile" });
  await expect(sheet.getByText("All 6")).toBeVisible();
  await attach(page, info, "profiles");
  await expect(sheet.getByText("Dark", { exact: true })).toHaveCount(0);
  await sheet.getByRole("button", { name: /^Lever/ }).tap();
  await sheet.getByRole("button", { name: /^Light/ }).tap();
  await expect(sheet.getByRole("article")).toContainText("Lever / Light");
  await attach(page, info, "a folder");
  await tablet.press("Use this profile");
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Profile: Lever \/ Light/ })).toBeVisible();
  expect(machine.service.state.profile.title).toBe("Lever / Light");
});

test("however much there is to say about a profile, it can be used", async ({ page, tablet }, info) => {
  const { profiles } = await tablet.open("normalShot");
  const wordy = {
    ...PROFILES.at(4)!,
    title: "Trendy 6 bar low pressure shot",
    author: "Somebody with quite a long name, and a friend",
    notes: "Some lightly roasted beans smell great, but resist being well extracted into a drink. ".repeat(9),
  };
  profiles.service.state.all = [...PROFILES, wordy];
  await tablet.reachText("Next: Brew");
  await page.getByRole("button", { name: /^Profile:/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Profile" });
  await sheet.getByRole("button", { name: /^Trendy/ }).tap();
  await attach(page, info, "a wordy profile");
  // The author gives way to what the colors are, which end where the chart does.
  const chart = (await sheet.getByRole("img", { name: "Planned pressure and flow" }).boundingBox())!;
  const flow = (await sheet.getByText("Flow", { exact: true }).boundingBox())!;
  const author = (await sheet.getByRole("article").getByText(wordy.author).boundingBox())!;
  const pressure = (await sheet.getByText("Pressure", { exact: true }).boundingBox())!;
  expect(flow.x + flow.width).toBeCloseTo(chart.x + chart.width, 0);
  expect(author.x + author.width).toBeLessThan(pressure.x);
  expect(flow.height).toBeLessThan(30);
  // Whole, and not only on the page but also in the sheet, which cuts off what doesn't fit.
  const use = (await page.getByRole("button", { name: "Use this profile" }).boundingBox())!;
  const around = (await sheet.boundingBox())!;
  expect(use.y + use.height).toBeLessThan(around.y + around.height - 10);
  const panel = (await sheet.getByRole("article").boundingBox())!;
  expect(panel.y + panel.height).toBeLessThan(use.y);
  await sheet.getByRole("article").evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await tablet.press("Use this profile");
  await expect(page.getByRole("button", { name: /^Profile: Trendy/ })).toBeVisible();
});

test("a profile is chosen on the Brew tab, and Setup has it too", async ({ page, tablet }, info) => {
  const { machine, workflow } = await tablet.open("normalShot");
  // As some skins and plugins write it.
  Object.assign(workflow.service.state.current.context, { grinderSetting: "29.00" });
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("29");
  await tablet.press("Brew");
  await expect(page.getByText("29", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Profile:/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Profile" });
  await sheet.getByRole("button", { name: /^Lever/ }).tap();
  await sheet.getByRole("button", { name: /^Light/ }).tap();
  await tablet.press("Use this profile");
  await expect(sheet).toHaveCount(0);
  const profile = page.getByRole("button", { name: /^Profile: Lever \/ Light/ });
  await expect(profile).toBeVisible();
  expect(machine.service.state.profile.title).toBe("Lever / Light");
  await attach(page, info, "the Brew tab's profile");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Drinks");
  await expect(profile).toBeVisible();
});

test("the first time, Ritual says what it needs", async ({ page, tablet }, info) => {
  const { settings } = await tablet.open("normalShot", { isNew: true, gatewayMode: "disabled" });
  await expect(page.getByRole("heading", { name: "Welcome to Ritual" })).toBeVisible();
  await expect(page.getByText("Turn on tracking mode first")).toBeInViewport({ ratio: 0.99 });
  await attach(page, info, "welcome");
  await tablet.press("Turn on");
  await tablet.press("Make a coffee");
  await tablet.reachText("Next: Brew");
  expect(settings.service.state).toMatchObject({ gatewayMode: "tracking", blockOnNoScale: true });
  await tablet.reload();
  await tablet.reachText("Next: Brew");
});

test("the cup that's taken away as soon as the shot stops leaves a good shot", async ({ page, tablet }) => {
  const { machine, scale } = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  scale.service.tare();
  machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Pouring");
  await tablet.reach(async () => machine.service.status.state !== "espresso");
  await tablet.pass(0.3);
  scale.service.state.load = grams(-182);
  await tablet.reach(() => page.getByText(/^1:\d/).first().isVisible());
  await expect(page.getByText(/Stopped at/)).toHaveCount(0);
});

for (const [name, cup, during, after, why, most] of [
  ["without a cup stops at once", "missing", undefined, "The weight didn't go up", "There should have been coffee", 50],
  // The mock's coffee holds back 32ml less than a real one does.
  [
    "beside the scale stops at its yield",
    "beside",
    "The weight isn't going up.",
    "The weight didn't",
    "Stopped at about",
    70,
  ],
  ["whose cup is lifted stops at its yield", "lifted", "Cup off the scale.", "The cup left", "Stopped at about", 42],
] as const) {
  test(`a shot ${name}, and says why`, async ({ page, tablet }, info) => {
    const { machine, scale } = await tablet.open("normalShot");
    if (cup === "beside") {
      await tablet.press("Settings");
      await tablet.press("Brewing");
      await page.getByRole("switch", { name: "Stop if the weight doesn't go up" }).tap();
      await attach(page, info, "the switch");
      await tablet.press("Drinks");
    }
    await tablet.reachStatus("Ready");
    machine.service.tapGroupHead("espresso");
    await tablet.reachStatus("Pouring");
    let intoCup = 0;
    let isLifted = cup !== "lifted";
    const { state } = scale.service;
    let load = state.load;
    /** What falls lands beside the scale. */
    const pour = async () => {
      intoCup += Math.max(0, state.load - load);
      if (!isLifted && intoCup > 18) {
        isLifted = true;
        state.load = grams(state.load - 200);
      } else if (isLifted) state.load = load;
      load = state.load;
      return false;
    };
    if (during) {
      await tablet.reach(async () => (await pour()) || page.getByText(during).isVisible());
      await attach(page, info, `pouring, cup ${cup}`);
      expect(await cutOff(page)).toEqual([]);
    }
    await tablet.reach(async () => (await pour()) || page.getByRole("heading", { name: after }).isVisible());
    await attach(page, info, `stopped, cup ${cup}`);
    expect(intoCup).toBeGreaterThan(25);
    expect(intoCup).toBeLessThan(most);
    await expect(page.getByText(why)).toBeVisible();
    expect(await cutOff(page)).toEqual([]);
  });
}

test("a machine that's lost while it pours may go on, and what's in the cup is still weighed", async ({
  page,
  tablet,
}, info) => {
  const { machine } = await tablet.open("machineDisconnects");
  await tablet.reachStatus("Ready");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("It's finished");
  await expect(page.getByText(/Stopped at/)).toHaveCount(0);
  await attach(page, info, "machine lost");
  expect(await cutOff(page)).toEqual([]);
});
