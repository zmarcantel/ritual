// Any number between minus and plus, or in a dial, can be typed.

import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

test("a number is typed where it is, and counts with the next tap", async ({ page, tablet }, info) => {
  const { workflow } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const field = (name: string) => page.getByRole("textbox", { name, exact: true });
  const made = () => workflow.service.state.current.context;
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await page.getByRole("button", { name: /^Dose: / }).tap();
  await field("Dose").tap();
  await expect(field("Dose")).toHaveValue("18");
  await field("Dose").fill("20,5");
  await look("01 dose");
  // With the keyboard still open.
  await page.getByRole("button", { name: /^Dose: / }).tap();
  await tablet.reachMock(() => made().targetDoseWeight === 20.5);
  await page.getByRole("button", { name: /^Yield: / }).tap();
  await field("Yield").tap();
  await field("Yield").fill("44");
  await look("02 yield, in its panel");
  await field("Yield").press("Enter");
  await tablet.reachMock(() => made().targetYield === 44);
  await expect(page.getByText("Was 36g")).toBeVisible();
  await look("03 typed");
  await page.getByRole("button", { name: /^Yield: / }).tap();
  await page.getByRole("button", { name: "Brew", exact: true }).first().tap();
  await field("Grind").tap();
  await field("Grind").fill("31");
  await look("04 Brew tab");
  await field("Dose").tap();
  await tablet.reachMock(() => made().grinderSetting === "31");
  await tablet.press("Settings");
  await page.getByRole("button", { name: /^Milk and/ }).tap();
  await page.getByRole("button", { name: /Edit/ }).first().tap();
  await field("Weight of 1ml").tap();
  await expect(field("Weight of 1ml")).toHaveValue("1.03");
  await field("Weight of 1ml").fill("1.05");
  await look("05 milk");
  await page.getByRole("button", { name: "Save", exact: true }).tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("times are typed as times", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await page.getByRole("button", { name: "Hot Water", exact: true }).tap();
  await page.getByRole("button", { name: /^Green Tea/ }).tap();
  const steep = page.getByRole("textbox", { name: "Steep", exact: true });
  await steep.tap();
  await steep.fill("2.40");
  await attach(page, info, "01 steep");
  await steep.press("Enter");
  await expect(page.getByText("2:40", { exact: true })).toBeVisible();
  await tablet.press("Settings");
  await page.getByRole("button", { name: /^Sleep/ }).tap();
  await page.getByRole("button", { name: /Add a wake-up time/ }).tap();
  const time = page.getByRole("dialog").getByLabel("Time", { exact: true }).locator("input");
  await time.tap();
  await time.fill("06:45");
  await attach(page, info, "02 wake up");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("button", { name: "More time" }).tap();
  await expect(page.getByText(/^6:50/)).toBeVisible();
});
