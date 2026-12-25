// That the built skin runs in each browser. Decaid's part is only two answers here: R00024 brings the mock.

import { expect, test } from "@playwright/test";

test("opens without errors, and asks for tracking mode", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  // Whatever is on Decaid's port on this computer must never get any of this.
  await page.routeWebSocket(/\/ws\/v1\//, () => {});
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({ json: { gatewayMode: "disabled" }, headers: { "Access-Control-Allow-Origin": "*" } }),
  );

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Ritual needs Decaid's tracking mode" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to tracking" })).toBeInViewport();
  expect(errors).toEqual([]);
});
