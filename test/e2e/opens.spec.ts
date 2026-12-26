import { expect, test } from "./fixtures.ts";

test("asks for tracking mode, and switches to it", async ({ page, tablet }) => {
  const decaid = await tablet.open("normalShot", { gatewayMode: "disabled" });
  await expect(page.getByRole("heading", { name: "Ritual needs Decaid's tracking mode" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to tracking" })).toBeInViewport();
  await tablet.press("Switch to tracking");
  await tablet.reachStatus("Ready");
  expect(decaid.settings.service.state.gatewayMode).toBe("tracking");
});
