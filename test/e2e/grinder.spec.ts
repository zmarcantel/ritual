// Grinders: adding them, a grind for each, and a record that another app changed.

import type { Page } from "@playwright/test";
import { attach, cutOff, expect, test } from "./fixtures.ts";

const tap = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
const type = (page: Page, label: string | RegExp, text: string) => page.getByLabel(label, { exact: true }).fill(text);
const openPanel = (page: Page) => page.getByRole("banner").getByRole("button", { expanded: false }).tap();
const grind = (page: Page) => page.getByRole("textbox", { name: "Grind", exact: true });

test("two grinders, each with its own grind", async ({ page, tablet }, info) => {
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const decaid = await tablet.open("normalShot");
  const context = () => decaid.workflow.service.state.current.context;
  Object.assign(context(), { grinderSetting: "2.4" });
  decaid.coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  await tap(page, /^Coffee:/);
  await tap(page, /^Huila/);

  await openPanel(page);
  await look("00 panel");
  await tablet.press("Add a grinder");
  await type(page, "Brand", "Niche");
  await type(page, "Model", "Zero");
  await type(page, "Size (mm)", "63mm");
  await tap(page, "Conical");
  await look("01 add");
  await tablet.press("Add");
  await expect(page.getByRole("button", { name: "Niche Zero 63mm conical" })).toBeVisible();
  await look("02 one");
  await tablet.press("Close");
  await tablet.reachMock(() => context().grinderModel === "Niche Zero");
  await tablet.reachText("Niche Zero");
  // There's nothing to choose.
  await expect(page.getByRole("button", { name: /^Grinder:/ })).toHaveCount(0);
  await look("03 setup");

  await openPanel(page);
  await tablet.press("Change");
  await tablet.press("Add a grinder");
  await type(page, "Model", "DF64");
  await type(page, "Size (mm)", "64");
  await tap(page, "Flat");
  await tap(page, "1");
  await tap(page, "Add other burrs for it");
  await page.getByLabel("Burrs, if they have a name").nth(1).fill("SSP");
  await look("04 other burrs");
  await tablet.press("Add");
  await expect(page.getByRole("button", { name: /^DF64\s*SSP/ })).toBeVisible();
  await look("05 list");
  await tap(page, /^DF64\s*64mm flat/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tablet.reachText("First time on the DF64.");
  await tablet.reachMock(() => context().grinderSetting === undefined && context().grinderModel === "DF64");
  await look("06 first time");
  await grind(page).fill("24");
  await grind(page).blur();
  await tablet.reachMock(() => context().grinderSetting === "24");
  // As long as it can be.
  await grind(page).fill("12.34567");
  await grind(page).blur();
  await tablet.reachMock(() => context().grinderSetting === "12.34567");
  expect(await grind(page).evaluate((it) => it.scrollWidth - it.clientWidth)).toBe(0);
  // Zeros at the end say nothing.
  await grind(page).fill("29.00");
  await grind(page).blur();
  await tablet.reachMock(() => context().grinderSetting === "29");
  await expect(grind(page)).toHaveValue("29");
  await look("07 a whole number");
  // The Brew tab goes by the same grinder.
  await tablet.press("Brew");
  await tap(page, "More grind");
  await tablet.reachMock(() => context().grinderSetting === "30");
  await tablet.press("Drinks");
  await grind(page).fill("24");
  await grind(page).blur();
  await tablet.reachMock(() => context().grinderSetting === "24");
  await tablet.press("Next: Brew");
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reachText("Another Espresso");
  await tablet.press("Another Espresso");
  await tap(page, /^Grinder:/);
  await tap(page, /^Niche Zero/);
  await tablet.reachMock(() => context().grinderSetting === "2.4");
  await expect(grind(page)).toHaveValue("2.4");
});

test("a record that another app changed is asked about, but never in the way", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  const ritual = {
    version: 1,
    brand: "Niche",
    model: "Zero",
    burrs: [{ id: "a", size: 63, shape: "conical" }],
    burrsIn: "a",
    step: 0.1,
  };
  const fields = { burrSize: 64, burrType: "conical", settingSmallStep: 0.1, extras: { ritual } };
  decaid.grinder.service.addRecord("one", "Niche Duo", fields);
  await tablet.reload();
  await tablet.reachText("Both apps will have the same.");
  await attach(page, info, "01 which to use");
  await tablet.press("Not now");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tablet.reachText("Next: Brew");
  await attach(page, info, "02 still there");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("See changes");
  await tablet.press("Use the other app's");
  await tablet.reach(async () => (await page.getByText("Another app changed").count()) === 0);
  expect(decaid.grinder.service.state.records.get("one")).toMatchObject({
    model: "Niche Duo",
    burrSize: 64,
    extras: { ritual: { burrs: [{ size: 64 }] } },
  });
  // With one difference, the buttons have the values. Ritual's goes back into Decaid's own field.
  decaid.grinder.service.state.records.get("one")!.burrSize = 71;
  await tablet.reload();
  await tablet.reachText("Use 71mm");
  await attach(page, info, "03 one difference");
  await tablet.press("Use 64mm");
  await tablet.reach(async () => (await page.getByText("Another app changed").count()) === 0);
  expect(decaid.grinder.service.state.records.get("one")).toMatchObject({ model: "Niche Duo", burrSize: 64 });
});
