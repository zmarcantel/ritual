// Favorite drinks as recipes for other apps, and what another app changed in one.

import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

/** What another app has of one, and changes when somebody brews with it there. */
interface Row {
  readonly name: string;
  readonly dashboardVariables: Record<string, unknown>;
  readonly workflow: { readonly context: Record<string, unknown>; readonly steamSettings: Record<string, unknown> };
}

test("a favorite is a recipe in other apps, and what's changed there can be used", async ({ page, tablet }, info) => {
  const { coffees, store, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250, weightRemaining: 200 });
  Object.assign(workflow.service.state.current.context, { grinderSetting: "2.4" });
  await tablet.reload();
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
  const shared = () => (store.service.state.kept["dye2.reaplugin"]?.recipes ?? []) as Row[];
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await tap(/^Coffee:/);
  await tap(/^Huila/);
  await tap(/^Drink:/);
  await tap("Flat White is a favorite");
  await tablet.press("Close");
  await chooseDrink(page, "Flat White");
  await tablet.reachMock(() => shared().length === 1);
  const [row] = shared();
  expect(row).toMatchObject({
    name: "Flat White",
    beanName: "Huila",
    workflow: { context: { grinderSetting: "2.4" } },
  });

  Object.assign(row!.workflow.context, { grinderSetting: "2.2" });
  Object.assign(row!.workflow.steamSettings, { duration: 34 });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await tablet.reachText("Another app changed your Flat White.");
  await look("01 strip");
  await tablet.press("See changes");
  await look("02 comparison");
  await tablet.press("Use the other app's");
  await expect(page.getByText("Another app changed your Flat White.")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("2.2");
  await look("03 used");

  await tap(/^Drink:/);
  await tap("Flat White is a favorite");
  await tablet.reachMock(() => shared().length === 0);
});

test("recipes from other apps are picked from a list, each for a drink", async ({ page, tablet }, info) => {
  const { coffees, store } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250, weightRemaining: 200 });
  const row = (name: string, coffee: string, index: number, grind = 29) => ({
    id: `other-${index}`,
    name,
    beanName: coffee,
    beanRoaster: "Northside",
    capturedAt: new Date(2026, 11, 28, 12, 59 - index).toISOString(),
    dashboardVariables: { dose: 18, drink: 36, grind },
  });
  const rows = [
    row("Morning Flat White", "Huila", 0),
    row("Kona Espresso", "Kona", 1, 31),
    row("Black Apple", "Black Apple", 2, 28),
    row("Second Espresso", "Huila", 3, 27),
    ...Array.from({ length: 12 }, (_, index) => row(`Guest ${index + 1}`, `Coffee ${index + 1}`, index + 4)),
  ];
  store.service.state.kept["dye2.reaplugin"] = { recipes: rows };
  await tablet.reload();
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const box = (name: string) => page.getByRole("checkbox", { name });
  await tablet.reachText("Next: Brew");
  await tablet.pass(3);
  await expect(page.getByText("There are 16 recipes from other apps.")).toBeVisible();
  await look("01 strip");
  await tablet.press("See recipes");
  const add = page.getByRole("button", { name: /^Add/ });
  await expect(add).toBeDisabled();
  await box("Morning Flat White").tap();
  await box("Kona Espresso").tap();
  await expect(box("Second Espresso")).toContainText("Huila already gets “Morning Flat White”");
  await look("02 list");
  // It has no drink in its name, so that's asked first.
  await box("Black Apple").tap();
  await look("03 which drink");
  await page.getByRole("button", { name: /^Lungo/ }).tap();
  await expect(add).toHaveText("Add 3");
  await box("Second Espresso").tap();
  await expect(box("Morning Flat White")).not.toBeChecked();
  await box("Morning Flat White").tap();

  const place = await add.boundingBox();
  const last = box("Guest 12");
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  expect(await add.boundingBox()).toEqual(place);
  await expect(page.getByText("Each coffee gets the values of its recipe")).toBeInViewport({ ratio: 0.99 });
  await look("04 the end of the list");
  await last.tap();
  await page
    .getByRole("button", { name: /^Espresso/ })
    .last()
    .tap();
  // The list is still where it was.
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await expect(add).toHaveText("Add 4");
  await add.tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("from other apps")).toHaveCount(0);
  expect(store.service.state.kept["dye2.reaplugin"]?.recipes).toEqual(rows);

  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await page.getByRole("button", { name: /^Huila/ }).tap();
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("29");
  await tablet.press("Settings");
  await page.getByRole("button", { name: "Brewing", exact: true }).tap();
  await look("05 settings");
  await tablet.press("Choose");
  await expect(box("Morning Flat White")).toBeVisible();
});
