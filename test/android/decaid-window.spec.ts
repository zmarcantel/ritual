// Ritual inside Decaid's own window. Only what that window can change belongs here: its size, touch, live data, and what
// happens when it closes or goes to the background. Everything else about Ritual is tested in test/e2e, which is far faster.
//
// It only uses what's on every page: the tabs, the top bar, Stop and the screensaver. So a new page or a new design needs nothing here.

import { setTimeout as wait } from "node:timers/promises";
import { expect, test, type Page } from "@playwright/test";
import { WELCOMED_KEY } from "../../src/screens/welcomed.ts";
import { TABS } from "../../src/shell/tabs.ts";
import type { ShotStateEvent } from "../../.decaid/websocket-schemas.ts";
import { ask, hear } from "../real/decaid.ts";
import { weightOn } from "../real/weight-on.ts";
import { say, step } from "./progress.ts";
import { closeDecaid, goHome, openDecaid, picture, skinPage, TABLET, tap } from "./tablet.ts";

/** Chromium writes what a page stores to the tablet at most 5 seconds later. */
const BROWSER_REMEMBERS_MS = 8_000;

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const stop = (page: Page) => button(page, "Stop");
const toSleep = (page: Page) => button(page, "Put the machine to sleep");
const toWake = (page: Page) => button(page, "Wake the machine");
const saver = (page: Page) => page.getByRole("main", { name: "Asleep" });

/** Decaid with Ritual in it, once it's connected to a machine that's ready. */
async function ritual(): Promise<Page> {
  return step("Opening Ritual, and waiting for its machine", async () => {
    await openDecaid();
    const page = await skinPage();
    // As after first-time setup.
    await page.evaluate((key) => localStorage.setItem(key, "yes"), WELCOMED_KEY);
    await page.reload();
    await expect(toSleep(page).or(toWake(page))).toBeEnabled();
    await ask("PUT", "/machine/state/idle");
    // Not only until it can be tapped: Ritual shows the screensaver when it has seen the machine awake, and that's what it says here.
    await expect(page.locator("header button[aria-expanded]")).toContainText("Ready");
    return page;
  });
}

test.beforeEach(() => say(`Test: ${test.info().title}`));

test("the page fills the screen, in Ritual's own font", async () => {
  const page = await ritual();
  const { width, height, density } = TABLET;
  const shown = await page.evaluate(async () => {
    await document.fonts.ready;
    const { scrollWidth, scrollHeight } = document.documentElement;
    return {
      width: innerWidth * devicePixelRatio,
      height: innerHeight * devicePixelRatio,
      density: devicePixelRatio * 160,
      scrolls: scrollWidth > innerWidth || scrollHeight > innerHeight,
      hasFont: [...document.fonts].some(({ family, status }) => family.includes("Geist") && status === "loaded"),
    };
  });
  expect(shown).toMatchObject({ scrolls: false, hasFont: true });
  // Less than a pixel of the page's own, because it only has whole ones.
  expect(Math.abs(shown.width - width)).toBeLessThan(2);
  expect(Math.abs(shown.height - height)).toBeLessThan(2);
  expect(Math.abs(shown.density - density)).toBeLessThan(2);
});

test("a finger lands on the tab that it's on, at every side", async () => {
  const page = await ritual();
  for (const { name } of [...TABS.left, ...TABS.right]) {
    await step(`Tapping ${name}`, async () => {
      await tap(page, button(page, name));
      await expect(button(page, name)).toHaveAttribute("aria-current", "page");
    });
    await test.info().attach(name, { body: await picture(), contentType: "image/png" });
  }
});

test("a shot is live, and Stop stops it", async () => {
  const page = await ritual();
  await step("Starting a shot, until there's more than 3g in the cup", async () => {
    // More than it reaches in the meantime, however slow the emulator is. Or it would stop by itself, before the tap.
    await ask("PUT", "/workflow", { context: { targetYield: 300 } });
    await ask("PUT", "/machine/state/espresso");
    await expect(stop(page)).toBeVisible();
    await expect.poll(() => weightOn(page)).toBeGreaterThan(3);
  });
  await test.info().attach("pouring", { body: await picture(), contentType: "image/png" });
  await step("Tapping Stop, until it has stopped", async () => {
    const stopped = hear<ShotStateEvent>("ws/v1/machine/shotState", ({ decision }) => decision?.kind === "stop");
    await tap(page, stop(page));
    await expect(stop(page)).toBeHidden();
    // It also stops by itself, at its weight, so this is what shows that the tap arrived.
    expect((await stopped).decision?.reason).toBe("apiStop");
  });
  expect(await ask("GET", "/machine/state")).toMatchObject({ state: { state: "idle" } });
});

test("it's up to date again after another app was on screen", async () => {
  const page = await ritual();
  await step("Leaving Decaid, and coming back to a machine that's asleep", async () => {
    await goHome();
    await ask("PUT", "/machine/state/sleeping");
    await openDecaid();
    await expect(saver(page)).toBeVisible();
  });
  await step("Tapping the screensaver, and then Wake", async () => {
    await tap(page, saver(page));
    await expect(toWake(page)).toBeEnabled();
    await tap(page, toWake(page));
    await expect(toSleep(page)).toBeEnabled();
  });
});

test("light or dark is remembered when Decaid starts again", async () => {
  const page = await ritual();
  const look = page.locator("html");
  const other = (await look.getAttribute("data-theme")) === "light" ? "dark" : "light";
  await tap(page, button(page, "Settings"));
  await tap(page, button(page, "Appearance"));
  await tap(page, button(page, other === "light" ? "Light" : "Dark"));
  await expect(look).toHaveAttribute("data-theme", other);
  // The browser only writes it down after a few seconds, and closing it like this doesn't give it the time.
  await step("Giving the browser time to remember it", () => wait(BROWSER_REMEMBERS_MS));
  await closeDecaid();
  await expect((await ritual()).locator("html")).toHaveAttribute("data-theme", other);
});
