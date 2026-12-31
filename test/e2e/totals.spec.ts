import { attach, cutOff, expect, test } from "./fixtures.ts";

test("every page of the settings is within reach, and the totals fit", async ({ page, tablet }, info) => {
  const { history, workflow } = await tablet.open("normalShot");
  const now = await page.evaluate(() => new Date().getTime());
  for (let index = 0; index < 60; index++) {
    const milk = { id: "whole", name: "Whole", density: 1.03, inDrink: 190, poured: 215, seconds: 34 };
    history.service.add({
      id: `before-${index}`,
      timestamp: new Date(now - index * 9 * 86_400_000).toISOString(),
      workflow: {
        ...workflow.service.state.current,
        context: {
          coffeeName: ["Los Pirineos Anaerobic Natural Red Bourbon", "Huila", "Kieni"][index % 3]!,
          coffeeRoaster: "Northside Coffee Roasters",
          targetDoseWeight: 18,
          targetYield: 36,
          grinderModel: "Mazzer Philos",
        },
      },
      annotations: {
        actualYield: 36,
        extras: { ritual: { seconds: 28, drink: { kind: "latte", name: "Latte", like: "latte", milk } } },
      },
    });
  }
  await tablet.press("Settings");
  const nav = page.getByRole("navigation", { name: "Settings" });
  const last = nav.getByRole("button").last();
  await expect(last).toHaveText("Updates and About");
  await expect(last).toBeInViewport({ ratio: 1 });
  await tablet.press("Totals");
  await expect(page.getByRole("region", { name: "Espresso" })).toContainText("60");
  await attach(page, info, "drinks");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("region", { name: "Most brewed" }).scrollIntoViewIfNeeded();
  await attach(page, info, "the end of drinks");
  await tablet.press("Maintenance");
  await expect(page.getByRole("region", { name: "Ground with" })).toContainText(/1\.1kg 60 shots since \w+ \d+, \d{4}/);
  await attach(page, info, "maintenance");
  expect(await cutOff(page)).toEqual([]);
});
