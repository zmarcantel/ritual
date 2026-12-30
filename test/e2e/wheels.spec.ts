// Times are turned to, on wheels. Nothing opens a keyboard for them.

import type { Locator, Page } from "@playwright/test";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

const wheel = (page: Page, name: string) => page.getByRole("dialog").getByRole("spinbutton", { name, exact: true });
/** What's in the middle of it, once it's there. */
const isAt = (it: Locator, text: string) =>
  expect
    .soft(it)
    .toHaveAttribute("aria-valuetext", text)
    .then(() => expect(it.getByText(text, { exact: true })).toHaveCSS("opacity", "1"));

/** As a finger does it. */
const flick = (it: Locator, index: number) =>
  it.evaluate((wheel, top) => {
    wheel.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    wheel.scrollTo({ top });
  }, index * 56);

test("a steep time has minutes and seconds", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await page.getByRole("button", { name: "Hot Water", exact: true }).tap();
  await page.getByRole("button", { name: /^Green Tea/ }).tap();
  await page.getByRole("button", { name: "Steep: 2:00. Change" }).tap();
  await isAt(wheel(page, "Minutes"), "2");
  await isAt(wheel(page, "Seconds"), "00");
  await attach(page, info, "01 open");
  // The next one is in sight.
  await wheel(page, "Minutes").getByText("3", { exact: true }).tap();
  await isAt(wheel(page, "Minutes"), "3");
  await flick(wheel(page, "Seconds"), 6);
  await isAt(wheel(page, "Seconds"), "30");
  await expect(page.getByRole("dialog").getByText("Was 2:00")).toBeVisible();
  await attach(page, info, "02 turned");
  await expect(page.getByRole("button", { name: "Steep: 3:30. Change" })).toHaveCount(1);
  // It has come to rest.
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "Reset", exact: true }).tap();
  await isAt(wheel(page, "Minutes"), "2");
  await isAt(wheel(page, "Seconds"), "00");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await cutOff(page)).toEqual([]);
});

test("steam has seconds, with minus and plus beside them", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await page.getByRole("button", { name: "Steam", exact: true }).tap();
  await page.getByRole("button", { name: "Time: 25s. Change" }).tap();
  await isAt(wheel(page, "Seconds"), "25");
  await flick(wheel(page, "Seconds"), 40);
  await isAt(wheel(page, "Seconds"), "45");
  // It has come to rest.
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "More time" }).tap();
  await isAt(wheel(page, "Seconds"), "46");
  await attach(page, info, "01 the Steam tab");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Time: 46s. Change" })).toBeVisible();
  await page.getByRole("button", { name: "Drinks", exact: true }).tap();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await page.getByRole("button", { name: /^Steam time: / }).tap();
  await expect(wheel(page, "Seconds")).toBeVisible();
  await attach(page, info, "02 in a drink");
});

test("times of day have hours and minutes", async ({ page, tablet }, info) => {
  const { settings } = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Sleep and Wake");
  await page.getByRole("button", { name: /^Bedtime: / }).tap();
  await isAt(wheel(page, "Hour"), "10");
  await attach(page, info, "01 bedtime");
  await wheel(page, "Hour").getByText("11", { exact: true }).tap();
  await isAt(wheel(page, "Hour"), "11");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Bedtime: 11:00 PM. Change" })).toBeVisible();
  await tablet.reachMock(() => settings.service.others.nightModeSleepTime === 23 * 60);
  await tablet.press("Add a wake-up time");
  await isAt(wheel(page, "AM or PM"), "AM");
  await wheel(page, "Hour").getByText("7", { exact: true }).tap();
  await isAt(wheel(page, "Hour"), "7");
  await attach(page, info, "02 wake-up time");
  await tablet.press("Save");
  await expect(page.getByText("7:30 AM", { exact: true })).toBeVisible();
});
