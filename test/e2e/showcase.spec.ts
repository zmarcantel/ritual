// Every component, at the sizes of a tablet and of phones, in both themes. The pictures are in the report, to look at.

import { expect, test, type Page } from "@playwright/test";
import { BUILT_SHOWCASE } from "./addresses.ts";

const SIZES = {
  tablet: { width: 1133, height: 744 },
  phone: { width: 393, height: 852 },
  "small phone": { width: 360, height: 640 },
} as const;
const SMALLEST_TARGET = 44;

/** What can be touched, and is smaller than a finger needs. */
const tooSmall = (page: Page) =>
  page.locator('button, [role="slider"]').evaluateAll(
    (all, least) =>
      all
        .map((element) => ({ name: element.ariaLabel ?? element.textContent, box: element.getBoundingClientRect() }))
        .filter(({ box }) => Math.min(box.width, box.height) < least)
        .map(({ name, box }) => `${name}: ${box.width} × ${box.height}`),
    SMALLEST_TARGET,
  );

/** What sticks out of the section that it's in. */
const stickingOut = (page: Page) =>
  page.locator(".shown").evaluateAll((sections) =>
    sections.flatMap((section) => {
      const { left, right } = section.getBoundingClientRect();
      /** Or cut off, such as the notches of a scale that go on. */
      const isScrolled = (element: Element): boolean =>
        element.parentElement !== null &&
        element.parentElement !== section &&
        (getComputedStyle(element.parentElement).overflowX !== "visible" || isScrolled(element.parentElement));
      return [...section.querySelectorAll("button, p, small, b")]
        .filter((element) => !isScrolled(element) && !element.closest('[role="group"][data-height]'))
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.left < left || box.right > right;
        })
        .map((element) => `${section.ariaLabel}: ${element.textContent}`);
    }),
  );

for (const [name, viewport] of Object.entries(SIZES)) {
  for (const theme of ["dark", "light"] as const) {
    test(`every component fits a ${name}, ${theme}`, async ({ page }, info) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize(viewport);
      await page.goto(BUILT_SHOWCASE);
      if (theme === "light") await page.getByRole("button", { name: "Light" }).tap();
      await page.getByRole("button", { name: "Choose a milk" }).tap();
      await expect(page.getByRole("dialog", { name: "Milk" })).toBeVisible();

      expect(await stickingOut(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      expect(await tooSmall(page)).toEqual([]);
      expect(errors).toEqual([]);
      await info.attach(`${name}, ${theme}`, {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    });
  }
}

test("a dial follows a finger, wherever on the page it is", async ({ page }) => {
  await page.goto(BUILT_SHOWCASE);
  const handle = page.getByRole("slider", { name: "Yield" });
  const { x, y, width, height } = (await handle.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  // To the right, over the top.
  await page.mouse.move(x + width / 2 + 60, y + height / 2 - 20, { steps: 5 });
  await page.mouse.up();
  const value = Number(await handle.getAttribute("aria-valuenow"));
  expect(value).toBeGreaterThan(40);
  await page.getByRole("button", { name: "More yield" }).tap();
  // A tap is one step, although a browser sends a click after the touch.
  await expect(handle).toHaveAttribute("aria-valuenow", String(value + 1));
});
