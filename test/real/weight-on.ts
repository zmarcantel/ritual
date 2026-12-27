import type { Page } from "@playwright/test";

/** What Ritual says is on the scale: from the top bar, or from the page if that has it larger. NaN without a scale. */
export async function weightOn(page: Page): Promise<number> {
  const inBar = /Scale\s+([−\d.]+)g/.exec(await page.getByRole("banner").innerText())?.[1];
  const [large] = await page
    .getByRole("main")
    .getByText(/^−?\d+\.\dg$/)
    .allInnerTexts();
  return Number.parseFloat((inBar ?? large ?? "").replace("−", "-"));
}
