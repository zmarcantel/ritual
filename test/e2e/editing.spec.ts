// Changing what's saved: after tasting a drink, and on the page of a coffee.

import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

test("a grind that was too fine is changed after tasting, or on the coffee's page", async ({ page, tablet }, info) => {
  const { coffees, machine, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Proud Mary", name: "Ghost Rider" }, { weight: 250 });
  Object.assign(workflow.service.state.current.context, { grinderSetting: "29" });
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
  const made = () => workflow.service.state.current;
  const sheet = page.getByRole("dialog");
  const value = (name: string) => sheet.getByRole("group", { name, exact: true });
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tap(/^Coffee:/);
  await tap(/^Ghost Rider/);
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Skip Milk");
  await tablet.press("Skip Milk");
  await tablet.reachText("Next drink");
  await look("01 summary");

  await tablet.press("Changes?");
  await expect(sheet.getByRole("region")).toHaveCount(3);
  await sheet.getByRole("textbox", { name: "Grind" }).fill("31");
  await sheet.getByRole("textbox", { name: "Grind" }).blur();
  await expect(sheet.getByRole("button", { name: "Go back to 29" })).toBeVisible();
  await value("Milk").getByRole("button", { name: "Less milk" }).tap();
  await look("02 update and save");
  await tablet.look("light");
  await look("02 update and save, light");
  await tablet.look("dark");
  await tap("Save");
  await expect(page.getByRole("group", { name: "Saved: Grind, 29 to 31, Ghost Rider" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Saved: Milk, 130g to 125g, Flat White" })).toBeVisible();
  await look("03 saved");
  await tablet.press("Next drink");
  await tablet.reachMock(() => made().context.grinderSetting === "31");
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("31");

  await tap("Coffee");
  await tablet.reachText("18g at 31, 36g out, 90°");
  await page.getByRole("region", { name: "Ghost Rider" }).getByRole("button", { name: "Edit" }).first().tap();
  await value("Dose").getByRole("button", { name: "More dose" }).tap();
  await value("Temp").getByRole("button", { name: "More temp" }).tap();
  await value("Grind").getByRole("button", { name: "Less grind" }).tap();
  await look("04 edit a coffee");
  await tap("Save");
  await tablet.reachText("18.1g at 30.9, 36g out, 90.5°");
  // It's the one in use, so the machine has it too.
  await tablet.reachMock(
    () => made().context.grinderSetting === "30.9" && made().profile?.steps?.[0]?.temperature === 90.5,
  );
});
