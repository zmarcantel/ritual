import type { Page } from "@playwright/test";
import { expect, Tablet, test } from "./fixtures.ts";

/**
 * Whether a side is where it is in today's browser. An old one rounds the height of a line of text down to a whole pixel, which
 * adds up down the page. So it's 3 pixels, or a hundredth of the way.
 */
const isAlmost = (side: number, today: number) => Math.abs(side - today) <= Math.max(3, Math.abs(today) / 100);

test("looks the same in an old browser as in today's", async ({
  page,
  tablet,
  mock,
  isOld,
  playwright,
  contextOptions,
  proxy,
  baseURL,
  viewport,
}) => {
  test.skip(!isOld, "This is today's browser.");
  await tablet.open("normalShot");
  await tablet.reachStatus("Ready");

  const today = await playwright.chromium.launch({ executablePath: playwright.chromium.executablePath() });
  try {
    const context = await today.newContext({
      ...contextOptions,
      proxy,
      baseURL,
      viewport,
      isMobile: true,
      hasTouch: true,
    });
    const todaysPage = await context.newPage();
    const todaysTablet = new Tablet(todaysPage, mock, false);
    await todaysTablet.show();
    await todaysTablet.reachStatus("Ready");

    const before = await looks(todaysPage);
    const after = await looks(page);
    expect(after.map(({ name, style }) => ({ name, style }))).toEqual(
      before.map(({ name, style }) => ({ name, style })),
    );
    const moved = after
      .map(({ name, box }, i) => ({ name, box, today: before[i]!.box }))
      .filter(({ box, today }) => !box.every((side, i) => isAlmost(side, today[i]!)))
      .map(({ name, box, today }) => `${name}: ${box.join(", ")}, and today ${today.join(", ")}`);
    expect(moved).toEqual([]);
  } finally {
    await today.close();
  }
});

/** Where everything on the page is, and the parts of its style that newer CSS would be used for. */
function looks(page: Page) {
  return page.evaluate(() =>
    [...document.body.querySelectorAll("*")].map((element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      const { color, backgroundColor, display, fontSize, fontWeight, opacity } = getComputedStyle(element);
      return {
        name: `${element.tagName.toLowerCase()} ${element.children.length === 0 ? element.textContent : ""}`.trim(),
        box: [left, top, right, bottom],
        style: { color, backgroundColor, display, fontSize, fontWeight, opacity },
      };
    }),
  );
}
