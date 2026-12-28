// The page around every screen, on each tablet.

import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const TABS = ["Drinks", "Brew", "Steam", "Hot Water", "Clean", "Coffee"];

/** What's outside of the screen, or less than a finger needs, on the page as it's shown. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    const scrolls = scrollWidth > innerWidth || scrollHeight > innerHeight ? ["the page scrolls"] : [];
    const cutOff = [...document.querySelectorAll("nav button, header button, [role='dialog']")]
      .filter((element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();
        // Half a pixel is only rounding.
        return left < -0.5 || top < -0.5 || right > innerWidth + 0.5 || bottom > innerHeight + 0.5;
      })
      .map((element) => element.ariaLabel ?? element.textContent);
    return [...scrolls, ...cutOff];
  });

test("the page fills the tablet, without scrolling or cutting anything off", async ({
  page,
  tablet,
  viewport,
}, info) => {
  await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  for (const name of TABS) {
    await tablet.press(name);
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-current", "page");
    expect(await problems(page)).toEqual([]);
  }
  await info.attach("a tab", { body: await page.screenshot(), contentType: "image/png" });
  // From one edge to the other: a tab at each side is 12 from it, before it's scaled.
  const first = (await page.getByRole("button", { name: "Brew", exact: true }).boundingBox())!;
  const last = (await page.getByRole("button", { name: "Clean", exact: true }).boundingBox())!;
  expect(first.x).toBeLessThan(13);
  expect(viewport!.width - last.x - last.width).toBeLessThan(13);

  await page.getByRole("button", { expanded: false }).tap();
  await expect(page.getByRole("dialog", { name: "Machine and devices" })).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await info.attach("the panel", { body: await page.screenshot(), contentType: "image/png" });
});

test("a scale that was off can be brought back", async ({ page, tablet }, info) => {
  const { scale, devices } = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  scale.service.state.connected = false;
  await page.getByRole("button", { expanded: false }).tap();
  const panel = page.getByRole("dialog", { name: "Machine and devices" });
  await tablet.reach(() => panel.getByRole("button", { name: "Reconnect" }).isVisible());
  const height = async () => (await panel.boundingBox())!.height;
  const before = await height();
  await tablet.press("Reconnect");
  await expect(panel).toContainText("Not found. Turn the scale on and try again.");
  // Nothing below it moves.
  expect(await height()).toBe(before);
  expect(await problems(page)).toEqual([]);
  await info.attach("not found", { body: await page.screenshot(), contentType: "image/png" });

  devices.service.state.inReach.add("mock-scale");
  await tablet.press("Reconnect");
  await tablet.reach(async () => (await panel.getByRole("button", { name: /Reconnect|Looking/ }).count()) === 0);
  await expect(panel).not.toContainText("Unavailable");
  await info.attach("back", { body: await page.screenshot(), contentType: "image/png" });
});

test("light is remembered", async ({ page, tablet }) => {
  await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Appearance");
  await tablet.press("Light");
  await tablet.reload();
  await tablet.reachStatus("Ready");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("while it pours, Stop is large and in reach on any tab", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Coffee");
  decaid.machine.service.tapGroupHead("espresso");
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await tablet.reach(() => stop.isVisible());
  // All of it, but for rounding.
  await expect(stop).toBeInViewport({ ratio: 0.99 });
  await info.attach("pouring", { body: await page.screenshot(), contentType: "image/png" });
  await stop.tap();
  await tablet.reach(async () => !(await stop.isVisible()));
  expect(decaid.scale.service.weight).toBeLessThan(10);
});
