// Making an espresso, step by step, on each tablet.

import type { Page, TestInfo } from "@playwright/test";
import { grams } from "../mock/server/units.ts";
import { expect, test } from "./fixtures.ts";

/** To look at, in the report. */
const attach = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path });
};

/** What's cut off, or covers something else, on the page that's shown. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const content = document.querySelector("main > div")!;
    const isTooTall = content.scrollHeight > content.clientHeight + 1 || content.scrollWidth > content.clientWidth + 1;
    return isTooTall
      ? [`${content.scrollWidth}x${content.scrollHeight} in ${content.clientWidth}x${content.clientHeight}`]
      : [];
  });

test("from the beans to the summary, and another one", async ({ page, tablet }, info) => {
  const { machine, scale, workflow, shots } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await attach(page, info, "setup");
  expect(await cutOff(page)).toEqual([]);

  // A cup, zeroed, and the beans.
  await page.getByLabel("Grind", { exact: true }).locator("visible=true").last().fill("2.4");
  await page.keyboard.press("Enter");
  scale.service.state.load = grams(12.3);
  await tablet.reach(async () => (await tablet.weight()) === 12.3);
  await page.getByRole("button", { name: "Less dose" }).tap();
  await attach(page, info, "setup, weighing");
  scale.service.state.load = grams(18);
  await tablet.reach(async () => (await tablet.weight()) === 18);
  expect(await cutOff(page)).toEqual([]);

  await tablet.press("Next: Brew");
  scale.service.state.load = grams(0);
  await tablet.reach(async () => (await tablet.weight()) === 0);
  await page.getByRole("button", { name: "More yield" }).tap();
  const answer = page.waitForResponse(/workflow$/);
  await page.clock.runFor(1_000);
  await answer;
  expect(workflow.service.state.current.context.targetYield).toBe(37);
  await attach(page, info, "brew");
  expect(await cutOff(page)).toEqual([]);

  machine.service.tapGroupHead("espresso");
  await tablet.reach(async () => (await tablet.weight()) > 15);
  await attach(page, info, "pouring");
  expect(await cutOff(page)).toEqual([]);
  await tablet.reachStatus("Settling");
  await attach(page, info, "settling");
  await tablet.reachText("Another Espresso");
  await attach(page, info, "summary");
  expect(await cutOff(page)).toEqual([]);

  await tablet.press("Another Espresso");
  await tablet.press("Next: Brew");
  await expect(page.getByText(/^Last shot: 3\d/)).toBeVisible();
  // Decaid misses a shot that starts right as the last one ends, and Ritual would stop it.
  await tablet.reach(async () => shots.service.state.shot === undefined);
  machine.service.tapGroupHead("espresso");
  await tablet.reach(async () => (await tablet.weight()) > 10 && (await tablet.weight()) < 20);
  await attach(page, info, "pouring, with the last one behind it");
  await tablet.press("Stop");
  await tablet.reachText("Brew again");
  await attach(page, info, "stopped early");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Brew again");
  await expect(page.getByText("Knock out the old puck.")).toBeVisible();

  await tablet.press("Brew");
  await attach(page, info, "the Brew tab");
  expect(await cutOff(page)).toEqual([]);
});

test("a profile is chosen from a folder", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await page.getByRole("button", { name: /^Profile:/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Profile" });
  await expect(sheet.getByText("All 6")).toBeVisible();
  await attach(page, info, "profiles");
  await expect(sheet.getByText("Dark", { exact: true })).toHaveCount(0);
  await sheet.getByRole("button", { name: /^Lever/ }).tap();
  await sheet.getByRole("button", { name: /^Light/ }).tap();
  await expect(sheet.getByRole("article")).toContainText("Lever / Light");
  await attach(page, info, "a folder");
  await tablet.press("Use this profile");
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Profile: Lever \/ Light/ })).toBeVisible();
  expect(machine.service.state.profile.title).toBe("Lever / Light");
});

test("the first time, Ritual says what it needs", async ({ page, tablet }, info) => {
  const { settings } = await tablet.open("normalShot", { isNew: true, gatewayMode: "disabled" });
  await expect(page.getByRole("heading", { name: "Welcome to Ritual" })).toBeVisible();
  await expect(page.getByText("Turn on tracking mode first")).toBeInViewport({ ratio: 0.99 });
  await attach(page, info, "welcome");
  await tablet.press("Turn on");
  await tablet.press("Make a coffee");
  await tablet.reachText("Next: Brew");
  expect(settings.service.state).toMatchObject({ gatewayMode: "tracking", blockOnNoScale: true });
  await tablet.reload();
  await tablet.reachText("Next: Brew");
});
