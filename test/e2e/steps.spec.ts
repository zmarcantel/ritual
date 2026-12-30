// The steps at the top of a drink: the first one has its name, and the last one is the summary.

import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

test("the first step says which drink it is, and the summary comes by itself and can be left", async ({
  page,
  tablet,
}, info) => {
  const { machine, scale } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    await tablet.look("light");
    await attach(page, info, `${name}, light`);
    await tablet.look("dark");
    expect(await cutOff(page)).toEqual([]);
  };
  const steps = page.getByRole("list").filter({ has: page.getByRole("button", { name: /^\W*Brew / }) });
  const step = (name: RegExp) => steps.getByRole("button", { name });
  const names = async (...expected: RegExp[]) => expect(steps.getByRole("button")).toHaveText(expected);
  await tablet.reachText("Ready");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await names(/^Setup/, /^Brew/, /^Milk/);

  await tablet.press("Next: Brew");
  await names(/^Flat White/, /^Brew/, /^Milk/);
  await look("01 Brew");
  // Before the shot, it's the way back.
  await step(/^Flat White/).tap();
  await expect(page.getByRole("button", { name: "Next: Brew" })).toBeVisible();
  await names(/^Setup/, /^Brew/, /^Milk/);
  await tablet.press("Next: Brew");

  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reachText("Skip Milk");
  await names(/^Flat White/, /Brew/, /^Milk\s*Whole, 30s$/, /^Summary$/);
  await look("02 Milk");
  await step(/^Flat White/).tap();
  const menu = page.getByRole("dialog", { name: "Drink" });
  for (const drink of ["Espresso", "Americano", "Hot Chocolate"]) {
    await expect(menu.getByRole("button", { name: new RegExp(`^${drink} (?!is)`) })).toBeDisabled();
  }
  await expect(menu.getByRole("button", { name: "Add a drink" })).toHaveCount(0);
  await look("03 only with milk");
  await menu.getByRole("button", { name: /^Cappuccino (?!is)/ }).tap();
  await names(/^Cappuccino/, /Brew/, /^Milk\s*Whole, \d+s$/, /^Summary$/);
  await look("04 Cappuccino");

  scale.service.state.load = grams(0);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  await expect(step(/^Cappuccino/)).toBeDisabled();
  await look("05 steaming");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Pour the milk into the cup");
  await expect(step(/^Summary in \d+s$/)).toBeEnabled();
  // The same time in both places, and Finish is still called that.
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toHaveText(/^Finish\d+s$/);
  await look("06 to pour");
  // Nobody touches it.
  await tablet.pass(11);
  await expect(page.getByRole("button", { name: "Next drink" })).toBeVisible();
  await look("07 summary");

  await step(/Milk/).tap();
  await expect(page.getByRole("list", { name: "In the pitcher" })).toBeVisible();
  await tablet.pass(12);
  await expect(page.getByRole("list", { name: "In the pitcher" })).toBeVisible();
  await look("08 looking back at Milk");
  await step(/Brew/).tap();
  await look("09 looking back at Brew");
  await step(/^Cappuccino/).tap();
  await look("10 looking back at Setup");
  await tablet.press("Back to Summary");
  // Nothing is heard of the machine. Everywhere else there's Stop then, but here everything is done.
  await page.clock.runFor(10_000);
  await tablet.reachStatus("Machine unavailable");
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
  await look("11 summary without the machine");
  await step(/Brew/).tap();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await tablet.press("Back to Summary");
  await expect(page.getByRole("button", { name: "Next drink" })).toBeVisible();
});

test("a long name is cut off, and an espresso has a summary too", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Ready");
  await tablet.reachText("Next: Brew");
  await page.getByRole("button", { name: /^Drink: / }).tap();
  await tablet.press("Add a drink");
  await page.getByLabel("Name").fill("Saturday Flat White with Oat");
  await page.getByRole("group", { name: "Start from" }).getByRole("button", { name: "Flat White" }).tap();
  await tablet.press("Add");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reachText("Skip Milk");
  await look("01 a long name");
  await tablet.press("Skip Milk");
  await tablet.reachText("Next drink");
  await look("02 skipped");
  await chooseDrink(page, "Espresso");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  await look("03 espresso");
});
