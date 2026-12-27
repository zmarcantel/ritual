import type { Page } from "@playwright/test";

/**
 * Lets Playwright find and tap things in the old browser. It needs `checkVisibility` for that, which came in Chromium 105.
 *
 * Playwright works both in the page and in a world of its own beside it: the same elements, with other JavaScript. So it's added
 * to both, and these tests wouldn't notice if Ritual itself used it. Call it after the page has opened, which makes new worlds.
 */
export async function helpPlaywright(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const worlds: number[] = [];
  session.on("Runtime.executionContextCreated", ({ context }) => worlds.push(context.id));
  // It tells about the worlds that are there already before it answers.
  await session.send("Runtime.enable");
  for (const contextId of worlds) {
    await session.send("Runtime.evaluate", { contextId, expression: `(${addCheckVisibility.toString()})()` });
  }
  await session.detach();
}

/** Runs in the page. Without options, it's about whether the element has a box. */
function addCheckVisibility(): void {
  if ("checkVisibility" in Element.prototype) return;
  Object.defineProperty(Element.prototype, "checkVisibility", {
    value(this: Element) {
      return this.getClientRects().length > 0;
    },
  });
}
