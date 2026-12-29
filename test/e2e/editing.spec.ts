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

test("a coffee has the drink's profile until it gets its own, and each brings back its grind", async ({
  page,
  tablet,
}, info) => {
  const { coffees, machine, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Proud Mary", name: "Ghost Rider" }, { weight: 250 });
  Object.assign(workflow.service.state.current.context, { grinderSetting: "29" });
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
  const grind = page.getByRole("dialog").getByRole("textbox", { name: "Grind" });
  const has = (profile: string, setting: string) =>
    tablet.reachMock(
      () =>
        machine.service.state.profile.title === profile &&
        workflow.service.state.current.context.grinderSetting === setting,
    );
  const edit = () =>
    page.getByRole("region", { name: "Ghost Rider" }).getByRole("button", { name: "Edit" }).first().tap();
  const useLight = async () => {
    await page.getByRole("button", { name: /^Lever/ }).tap();
    await page.getByRole("button", { name: /^Light/ }).tap();
    await tablet.press("Use this profile");
  };
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  const drinks = machine.service.state.profile.title;
  await tap(/^Coffee:/);
  await tap(/^Ghost Rider/);
  await tap("Coffee");
  await edit();
  await look("01 same as the drink");
  await tap("Profile: Same as the drink. Change");
  await useLight();
  await grind.fill("26");
  await grind.blur();
  await look("02 its own");
  await tap("Save");
  await has("Lever / Light", "26");

  await edit();
  await expect(grind).toHaveValue("26");
  await tap("Use drink's profile");
  await expect(grind).toHaveValue("29");
  await tap("Save");
  await has(drinks, "29");

  // Another drink's profile brings its own grind too.
  await tablet.press("Go to Drinks");
  await chooseDrink(page, "Latte");
  await tap(/^Drink: /);
  await tap("Edit Latte");
  await look("03 a drink");
  await tap("Profile: Same as Espresso. Change");
  await useLight();
  await look("04 a drink with its own");
  await tap("Save");
  await has("Lever / Light", "26");
});
