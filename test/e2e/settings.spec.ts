// The pages behind the cog. Sleep and the screensaver have tests of their own.

import { attach, cutOff, expect, test } from "./fixtures.ts";

test("every page of the settings fits, and Decaid hears of what's its own", async ({ page, tablet }, info) => {
  const { settings } = await tablet.open("normalShot");
  await tablet.press("Steam");
  await tablet.press("Settings");
  await expect(page.getByText("Weigh the milk").first()).toBeVisible();
  for (const [name, text] of [
    ["Appearance", "Look"],
    ["Brewing", "Stop a shot that nothing is weighing"],
    ["Milk and Steam", "Weigh the milk"],
    ["Water", "Sizes in"],
    ["About", "Serial number"],
  ] as const) {
    await tablet.press(name);
    await expect(page.getByText(text).first()).toBeVisible();
    expect(await cutOff(page)).toEqual([]);
    await attach(page, info, name);
  }
  await tablet.press("Brewing");
  const stops = page.getByRole("switch", { name: "Stop a shot that nothing is weighing" });
  await stops.tap();
  await tablet.reachMock(() => !settings.service.state.blockOnNoScale);
  await expect(stops).toHaveAttribute("aria-checked", "false");
});
