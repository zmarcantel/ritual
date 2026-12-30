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
  await page.getByRole("button", { name: "Drinks", exact: true }).tap();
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
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(1);
  await attach(page, info, "4 settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Save to Sencha");
  await tablet.reachText("Saved");
  await tablet.press("Done");
  await tablet.reachText("of 4.1g of leaf");
  await tablet.press("More water");
  await tablet.reachText("Save as a mug");
  await attach(page, info, "5 loose");
  expect(await cutOff(page)).toEqual([]);
});

test("a tea that's turned is only so for now, until it's saved", async ({ page, tablet }, info) => {
  const { workflow } = await tablet.open("normalShot");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const water = () => workflow.service.state.current.hotWaterData;
  await button("Hot Water").tap();
  await tablet.reachMock(() => water().targetTemperature === 80);
  await button("Less temperature").tap();
  await button("More steep").tap();
  // The machine makes it like that at once.
  await tablet.reachMock(() => water().targetTemperature === 79);
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(2);
  await attach(page, info, "1 turned");
  expect(await cutOff(page)).toEqual([]);
  await tablet.look("light");
  await attach(page, info, "2 turned, light");
  await tablet.look("dark");
  // A look at another tab loses nothing, and another tea does.
  await button("Steam").tap();
  await button("Hot Water").tap();
  await expect(button("Save to Green Tea")).toBeVisible();
  await button("Black Tea").tap();
  await button("Green Tea").tap();
  await expect(button("Save to Green Tea")).toHaveCount(0);
  await tablet.reachMock(() => water().targetTemperature === 80);

  await button("Less temperature").tap();
  await button("Save to Green Tea").tap();
  await tablet.reachText("Saved");
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(0);
  await attach(page, info, "3 saved");
  expect(await cutOff(page)).toEqual([]);
  await button("Undo").tap();
  await expect(button("Save to Green Tea")).toBeVisible();
});
