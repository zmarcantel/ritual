// Everything in the units that it isn't in at first. Some of them take more room, such as "131psi".

import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

test("a flat white in ounces, Fahrenheit and psi", async ({ page, tablet }, info) => {
  const { machine, scale, workflow, store } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const place = async (weight: number) => {
    scale.service.state.load = grams(weight);
    await tablet.pass(2);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Settings");
  await tablet.press("Display");
  for (const [name, unit] of [
    ["Coffee", "oz"],
    ["In the pitcher", "fl oz"],
    ["Temperature", "°F"],
    ["Pressure", "psi"],
    ["Water tank", "in"],
  ] as const) {
    await page.getByRole("group", { name, exact: true }).getByRole("button", { name: unit, exact: true }).tap();
  }
  await look("1 units");
  await tablet.reachMock(() => JSON.stringify(store.service.state.kept).includes("psi"));
  for (const name of ["Milk and Steam", "Water"]) {
    await tablet.press(name);
    await look(`2 ${name}`);
  }
  await tablet.press("Done");
  await look("3 setup");

  const before = workflow.service.state.current.context.targetYield ?? 0;
  await tablet.change("Yield", "More yield");
  await tablet.press("Next: Brew");
  await look("4 brew");
  // It's kept and sent in grams, and as a round number of them.
  await tablet.reachMock(() => workflow.service.state.current.context.targetYield !== before);
  const after = workflow.service.state.current.context.targetYield ?? 0;
  expect(after).toBeGreaterThan(before);
  expect(after).toBeLessThan(before + 3);
  expect(after * 10).toBeCloseTo(Math.round(after * 10), 6);

  machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Pouring");
  await tablet.reach(() =>
    page
      .getByText(/^1[0-3]\dpsi$/)
      .first()
      .isVisible(),
  );
  await tablet.pass(8);
  await look("5 pouring");
  await tablet.goOnToMilk();
  await place(0);
  await place(312);
  await tablet.press("Yes, zero it");
  await tablet.pass(2);
  await place(312 + 160);
  await expect(page.getByText("On target: 5.6oz on the scale").first()).toBeVisible();
  await look("6 milk");
  await tablet.press("Fine-tuning");
  // Someone with a scale and a pitcher needs both.
  await expect(page.getByText("That's 5.6oz on the scale").first()).toBeVisible();
  await look("7 fine-tuning");
  await tablet.press("Calibrate");
  // The scale was zeroed with the other pitcher on it. All of this is a pitcher too, so it has no volume.
  await place(312 + 312);
  await expect(page.getByRole("dialog").getByText("11.0oz")).toBeVisible();
  await tablet.press("Zero it");
  await tablet.pass(2);
  await place(312 + 312 + 120);
  await expect(page.getByText("Add about 3.9 fl oz of Whole Milk: 4.2oz on the scale")).toBeVisible();
  await expect(page.getByText("4.2oz on the scale", { exact: true })).toBeVisible();
  await look("8 calibrating");
});
