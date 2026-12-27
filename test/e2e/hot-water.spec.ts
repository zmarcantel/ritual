// Tea, from the mug to when it's ready.

import { grams } from "../mock/server/units.ts";
import { attach, cutOff, expect, test } from "./fixtures.ts";

test("a mug of tea, stopped halfway, and steeped", async ({ page, tablet }, info) => {
  const { machine, scale, workflow } = await tablet.open("normalShot");
  await page.getByRole("button", { name: "Hot Water" }).tap();
  await tablet.reachText("1 tea bag");
  await tablet.reachText("Mug on the scale");
  await attach(page, info, "1 tea");
  expect(await cutOff(page)).toEqual([]);

  // The machine hears what to pour a moment later.
  await tablet.reachMock(() => workflow.service.state.current.hotWaterData.volume === 192);
  scale.service.state.load = grams(312);
  machine.service.tapGroupHead("hotWater");
  await tablet.reachStatus("Pouring water");
  await tablet.reach(() => page.getByText(/^[3-5]\.\doz$/).isVisible());
  await attach(page, info, "2 pouring");
  expect(await cutOff(page)).toEqual([]);
  await tablet.stop();
  await tablet.reachText("New mug");
  await attach(page, info, "3 part");
  expect(await cutOff(page)).toEqual([]);

  await tablet.reachMock(() => workflow.service.state.current.hotWaterData.volume < 192);
  machine.service.tapGroupHead("hotWater");
  await tablet.reachStatus("Pouring water");
  await tablet.reachText("Take it out now");
  await attach(page, info, "4 steeping");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("button", { name: "Drinks" }).tap();
  await tablet.pass(121);
  await tablet.reachText("Tea ready");
  await attach(page, info, "5 ready");
  await page.getByText("Tea ready").tap();
  await attach(page, info, "6 panel");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Tea ready")).toHaveCount(0);
});

test("mugs, teas and settings", async ({ page, tablet }, info) => {
  const { scale } = await tablet.open("normalShot");
  await page.getByRole("button", { name: "Hot Water" }).tap();
  await tablet.reachText("Mug on the scale");
  await page.getByRole("button", { name: "Mug: 8oz. Change" }).tap();
  await attach(page, info, "1 mugs");
  await tablet.press("Add a mug");
  scale.service.state.load = grams(414);
  await tablet.reachText("Use 14oz");
  await tablet.press("Use 14oz");
  await attach(page, info, "2 a mug");
  await tablet.press("Add");
  await tablet.reachText("2 pours");
  await tablet.reachText("2 tea bags");

  await tablet.press("Add a tea");
  await page.getByLabel("Name").fill("Sencha");
  await attach(page, info, "3 a tea");
  await tablet.press("Add");
  await tablet.press("All settings");
  await tablet.press("Loose");
  await attach(page, info, "4 settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Done");
  await tablet.reachText("of 4.1g of leaf");
  await tablet.press("More water");
  await tablet.reachText("Save as a mug");
  await attach(page, info, "5 loose");
  expect(await cutOff(page)).toEqual([]);
});
