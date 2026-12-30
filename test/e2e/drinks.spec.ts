// The menu of drinks, and one that somebody adds.

import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

test("a drink of one's own is made with its own shot, and the next one with its own", async ({
  page,
  tablet,
}, info) => {
  const { machine } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
  const brews = (step: string) => tablet.reach(() => page.getByRole("button", { name: step }).isVisible());
  await tablet.reachText("Next: Brew");
  await tablet.reachText("Ready");
  await page.getByRole("button", { name: /^Drink: / }).tap();
  await look("01 menu");
  for (const drink of ["Cortado", "Flat White"]) await tap(`${drink} is a favorite`);
  await expect(page.getByRole("region", { name: "Favorites" }).getByRole("button")).toHaveText([
    "Cortado",
    "Flat White",
  ]);

  await tap("Add a drink");
  await page.getByLabel("Name").fill("Cortado");
  await expect(page.getByRole("alert")).toHaveText("There's one with this name.");
  await page.getByLabel("Name").fill("Morning Cortado");
  await page.getByRole("group", { name: "Start from" }).getByRole("button", { name: "Cortado" }).tap();
  await look("02 a new one");
  await page.getByRole("switch", { name: "Use the coffee's settings" }).tap();
  for (const own of ["Ratio", "Temperature"]) {
    await page.getByRole("group", { name: own }).getByRole("button", { name: "Set" }).tap();
  }
  await tap("Profile: Same as Espresso. Change");
  await tablet.press("Use this profile");
  await page.getByRole("group", { name: "Ratio" }).getByRole("button", { name: /^More/ }).tap();
  await look("03 its own shot");
  await tap("Add");
  await brews("Brew 38g");
  await look("04 setup");

  await tablet.press("Next: Brew");
  await look("05 brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reachText("Skip Milk");
  await look("06 milk");
  await tablet.press("Skip Milk");
  await tablet.reachText("Next drink");
  await look("07 summary");
  await chooseDrink(page, "Lungo");
  await brews("Brew 54g");
  await page.getByRole("button", { name: /^Drink: / }).tap();
  await expect(page.getByRole("region", { name: "Used lately" })).toContainText("Morning Cortado");
  await look("08 used lately");

  await page
    .getByRole("button", { name: /^Morning Cortado(?! is)/ })
    .first()
    .tap();
  await brews("Brew 38g");
  await page.getByRole("button", { name: /^Drink: / }).tap();
  await tap("Edit Morning Cortado");
  await look("09 editing it");
  await tap("Remove");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await expect(page.getByText("Rate the last Morning Cortado?")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Drink: Cortado/ })).toBeVisible();
  await brews("Brew 36g");
});

test("lifting the cup with the beans opens Brew, but not under somebody who's choosing", async ({ page, tablet }) => {
  const { scale } = await tablet.open("normalShot");
  const holds = async (weight: number) => {
    scale.service.state.load = grams(weight);
    await tablet.pass(2);
    await page.clock.runFor(2_000);
  };
  await tablet.reachText("Next: Brew");
  await tablet.reachText("Ready");
  const drink = page.getByRole("button", { name: /^Drink: / });
  await holds(18);
  await drink.tap();
  await holds(-84);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await holds(-84);
  await expect(page.getByRole("button", { name: "Next: Brew" })).toBeVisible();
  await holds(18);
  await holds(-84);
  await expect(page.getByRole("group", { name: "Yield" }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Espresso 18g/ }).tap();
  await holds(-84);
  await expect(page.getByRole("button", { name: "Next: Brew" })).toBeVisible();
});
