// The pages behind the cog. Sleep and the screensaver have tests of their own.

import { attach, cutOff, expect, test } from "./fixtures.ts";

test("every page of the settings fits, and Decaid hears of what's its own", async ({ page, tablet }, info) => {
  const { settings } = await tablet.open("normalShot");
  await tablet.press("Steam");
  await tablet.press("Settings");
  await expect(page.getByText("Weigh the milk").first()).toBeVisible();
  for (const [name, text] of [
    ["Display", "Water and mugs"],
    ["Brewing", "Stop if the scale is lost"],
    ["Milk and Steam", "Weigh the milk"],
    ["Water", "Stop by weight"],
    ["AI", "Scan bags"],
    ["Plugins", "Visualizer upload"],
    ["System", "Keep it charged to"],
  ] as const) {
    await tablet.press(name);
    await expect(page.getByText(text).first()).toBeVisible();
    expect(await cutOff(page)).toEqual([]);
    await attach(page, info, name);
  }
  await tablet.press("Screensaver");
  await tablet.press("Change hours");
  await expect(page.getByRole("group", { name: "Morning" })).toBeInViewport({ ratio: 0.99 });
  await attach(page, info, "Night");
  await tablet.press("Brewing");
  await expect(page.getByText("Stop if the scale is lost")).toBeInViewport({ ratio: 0.99 });
  const stops = page.getByRole("switch", { name: "Stop if the scale is lost" });
  await stops.tap();
  await tablet.reachMock(() => !settings.service.state.blockOnNoScale);
  await expect(stops).toHaveAttribute("aria-checked", "false");
});

test("a plugin with a page of its own opens it in the place of Ritual, and is told where to come back to", async ({
  page,
  tablet,
}) => {
  await tablet.open("normalShot");
  await tablet.press("Settings");
  await tablet.press("Plugins");
  await page.getByRole("button", { name: /^Auto Flow Calibration/ }).tap();
  const back = new URL("/", page.url()).href;
  // The page is the plugin's own, so the mock doesn't have it, and Decaid's spec doesn't say what it can be asked.
  const itsPage = /\/plugins\/auto-flow-cal\.reaplugin\/ui/;
  await page.route(itsPage, (route) => route.fulfill({ contentType: "text/html", body: "Calibration" }));
  await tablet.press("Calibrate");
  // Until it's there, and not only asked for: when a test ends, a request that's still open goes on to the mock.
  await page.waitForURL(itsPage);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(back);
});
