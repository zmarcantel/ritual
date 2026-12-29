// An espresso that's tapped while the milk waits.

import type { Page } from "@playwright/test";
import type { Simulation } from "../mock/simulate.ts";
import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test, type Tablet } from "./fixtures.ts";

const CUP = 150;

/** The espresso is done and its cup is off the scale. */
async function waitForMilk(page: Page, tablet: Tablet): Promise<Simulation> {
  const decaid = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Next: Brew");
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reachText("Skip Milk");
  const { state } = decaid.scale.service;
  state.load = grams(state.load - CUP);
  await tablet.pass(3);
  return decaid;
}
const shots = ({ history }: Simulation) => history.service.state.shots.size;

test("it's stopped before there's water, and the milk is still there", async ({ page, tablet }, info) => {
  const decaid = await waitForMilk(page, tablet);
  const { machine, scale } = decaid;
  const [before, saved] = [scale.service.state.load, shots(decaid)];
  // Not a flush, which many do while the milk waits.
  machine.service.tapGroupHead("flush");
  await tablet.reachStatus("Flushing");
  await tablet.reachStatus("Ready");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  machine.service.tapGroupHead("espresso");
  const popup = page.getByRole("dialog", { name: "Espresso stopped" });
  await tablet.reach(() => popup.isVisible());
  await tablet.reachStatus("Ready");
  await expect(popup).toContainText("the milk for your Flat White is still waiting, and there's no cup on the scale");
  await attach(page, info, "01 stopped");
  expect(await cutOff(page)).toEqual([]);
  expect(scale.service.state.load).toBe(before);
  await tablet.press("Continue with Milk");
  await expect(popup).toHaveCount(0);
  await expect(page.getByText("Skip Milk")).toBeVisible();
  expect(shots(decaid)).toBe(saved);
  // Decaid has zeroed the scale, and the pitcher and its milk are still weighed.
  await tablet.pass(4);
  scale.service.state.load = grams(before + 312);
  await tablet.pass(2);
  scale.service.state.load = grams(before + 312 + 130);
  await tablet.pass(3);
  await expect(page.getByText(/^130/).first()).toBeVisible();
});

test("it was meant, so one more tap brews it", async ({ page, tablet }, info) => {
  const { machine } = await waitForMilk(page, tablet);
  machine.service.tapGroupHead("espresso");
  await tablet.reach(() => page.getByRole("dialog", { name: "Espresso stopped" }).isVisible());
  await tablet.reachStatus("Ready");
  await tablet.press("Brew it");
  await expect(page.getByRole("dialog", { name: "Tap Espresso once more" })).toBeVisible();
  await attach(page, info, "02 once more");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
