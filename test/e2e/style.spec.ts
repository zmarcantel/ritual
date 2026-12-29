// A style: making one, choosing it, saving back to it, and making one from what was changed.

import type { Page } from "@playwright/test";
import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

const PITCHER = 300;
const tap = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();

test("a style is made once, goes with any drink, and takes back what's changed", async ({ page, tablet }, info) => {
  const { machine, scale, workflow } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
    await tablet.look("light");
    await attach(page, info, `${name}, light`);
    await tablet.look("dark");
  };
  const row = (name: string) => page.getByRole("dialog").getByRole("group", { name, exact: true }).first();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await look("01 setup, as usual");
  await tap(page, "Style: As Usual. Change");
  await look("02 no styles yet");
  await tablet.press("Add a style");
  await look("03 an empty form");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await page.getByRole("textbox", { name: "Name" }).fill("Longer Shot");
  await tap(page, "Set milk temperature");
  await tap(page, "Set ratio");
  for (let time = 0; time < 5; time++) await tap(page, "More ratio");
  await tap(page, "Set water temperature");
  await tap(page, "Set dose");
  await tap(page, "Set amount of water");
  await look("04 a filled form");
  await row("Dose").getByRole("button", { name: "Dose as usual" }).tap();
  await row("Water temperature").getByRole("button", { name: "Water temperature as usual" }).tap();
  await row("Amount of water").getByRole("button", { name: "Amount of water as usual" }).tap();
  await tap(page, "Add");
  await expect(page.getByRole("button", { name: "Style: Longer Shot. Change" })).toBeVisible();
  await look("05 setup, with a style");
  const made = () => workflow.service.state.current.context;
  await tablet.reachMock(() => made().targetYield === 45);
  await tap(page, "Style: Longer Shot. Change");
  await expect(page.getByRole("button", { name: /^Longer Shot/ })).toContainText("1:2.5, milk +5°");
  await look("06 choosing");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();

  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reach(() =>
    page
      .getByText(/to steam$/)
      .first()
      .isVisible(),
  );
  for (let time = 0; time < 3; time++) await tap(page, "More time");
  await tap(page, "Less milk in the drink");
  await look("07 milk");
  scale.service.state.load = grams(PITCHER);
  await tablet.pass(2);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Next drink");
  const box = page.getByRole("region", { name: "Flat White" });
  await expect(box.getByRole("checkbox", { name: /^Milk temp, 65° to \d\d°, Longer Shot, now \+\d+°$/ })).toBeVisible();
  await expect(box.getByRole("button", { name: "+ New style" })).toHaveCount(0);
  await look("08 unsaved");
  await box.getByRole("checkbox", { name: /^Milk temp/ }).tap();
  await tap(page, "Save");
  await look("09 saved");

  await tablet.press("Next drink");
  await tap(page, "Style: Longer Shot. Change");
  await tablet.press("Edit Longer Shot");
  await look("10 editing");
  await tap(page, "Remove");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await expect(page.getByRole("button", { name: "Style: As Usual. Change" })).toBeVisible();
  await tablet.reachMock(() => made().targetYield === 36);
});

test("what was changed becomes a new style, with only a name to fill in", async ({ page, tablet }, info) => {
  const { machine, scale } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reach(() =>
    page
      .getByText(/to steam$/)
      .first()
      .isVisible(),
  );
  for (let time = 0; time < 5; time++) await tap(page, "Less milk in the drink");
  for (let time = 0; time < 3; time++) await tap(page, "More time");
  scale.service.state.load = grams(PITCHER);
  await tablet.pass(2);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Next drink");
  const box = page.getByRole("region", { name: "Flat White" });
  await expect(box.getByRole("button", { name: "+ New style" })).toHaveCount(0);
  await box.getByRole("checkbox", { name: /^Milk, 130g to 105g/ }).tap();
  await box.getByRole("checkbox", { name: /^Steam time/ }).tap();
  await look("01 checked");
  await tablet.press("+ New style");
  await look("02 only a name is missing");
  await page.getByRole("textbox", { name: "Name" }).fill("Less but Hotter");
  await tap(page, "Add");
  await look("03 saved");
  await tablet.press("Next drink");
  await expect(page.getByRole("button", { name: "Style: Less but Hotter. Change" })).toBeVisible();
});
