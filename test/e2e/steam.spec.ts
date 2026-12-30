// Steam and a flush, on their own tabs.

import { attach, cutOff, expect, test } from "./fixtures.ts";

test("steam, from its settings to the end", async ({ page, tablet }, info) => {
  const { machine, workflow } = await tablet.open("normalShot");
  await page.getByRole("button", { name: "Steam" }).tap();
  await tablet.reachText("Temperature");
  await attach(page, info, "steam");
  expect(await cutOff(page)).toEqual([]);
  // A second more, and the machine hears of it, with the extra time.
  const answer = page.waitForResponse(/workflow$/);
  await tablet.change("Time", "More time");
  await tablet.change("Flow", "Less flow");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await attach(page, info, "steam, not saved");
  await page.clock.runFor(1_000);
  await answer;
  expect(workflow.service.state.current.steamSettings).toMatchObject({
    duration: 30,
    flow: 0.7,
    targetTemperature: 160,
  });

  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Steaming");
  await tablet.reachText("20s to go");
  await tablet.reach(() => page.getByText(/^11s$/).first().isVisible());
  await attach(page, info, "steaming");
  expect(await cutOff(page)).toEqual([]);
  await tablet.reachText("Stop in 2");
  await attach(page, info, "nearly");
  await tablet.reachText("On time");
  await attach(page, info, "on time");
  await tablet.reachText("2s over");
  await attach(page, info, "over");
  // Its time ran out, so the machine waits.
  await tablet.reachStatus("Tap Stop to purge");
  await attach(page, info, "tap to purge");
  expect(await cutOff(page)).toEqual([]);
  await tablet.look("light");
  await attach(page, info, "tap to purge, light");
  await tablet.look("dark");
  // Any other tap points at what to do.
  const flashing = () => page.evaluate(() => document.getAnimations().length);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const tab = (await page.getByRole("button", { name: "Coffee" }).boundingBox())!;
  await page.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2);
  expect(await flashing()).toBe(2);
  await expect(page.getByRole("button", { name: "Stop to purge", exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tablet.stop();
  await tablet.reachText("Purging the wand");
  await attach(page, info, "purging");
  await tablet.reachStatus("Ready");
  await tablet.reachText("Temperature");
  // Now somebody knows that it was right.
  await tablet.press("Save");
  await tablet.reachText("Saved");
  await attach(page, info, "saved");
});

test("a flush from another tab, which comes back", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  machine.service.tapGroupHead("flush");
  await tablet.reachStatus("Flushing");
  await tablet.reachText("of 10s");
  await tablet.reach(() => page.getByText(/^4s$/).isVisible());
  await attach(page, info, "flushing");
  await tablet.reachStatus("Ready");
  await page.getByRole("button", { name: "Clean" }).tap();
  await tablet.reachText("Flow");
  await attach(page, info, "flush");
  expect(await cutOff(page)).toEqual([]);
});
