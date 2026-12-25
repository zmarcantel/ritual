// An example of an end-to-end test. Replace it once Ritual has a screen worth testing.

import { expect, test } from "@playwright/test";

test("opens without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Ritual" })).toBeVisible();
  expect(errors).toEqual([]);
});
