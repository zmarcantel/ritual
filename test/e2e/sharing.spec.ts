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
