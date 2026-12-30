// What's changed for a drink, how that shows, and saving it on the summary.

import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

const PITCHER = 300;

test("what was changed for a Flat White is marked, and each can be saved", async ({ page, tablet }, info) => {
  const { coffees, machine, scale, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  Object.assign(workflow.service.state.current.context, { grinderSetting: "2.4" });
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
    await tablet.look("light");
    await attach(page, info, `${name}, light`);
    await tablet.look("dark");
  };
  const box = page.getByRole("region", { name: "Flat White" });
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
  const reach = (text: RegExp) => tablet.reach(() => page.getByText(text).first().isVisible());
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tap(/^Coffee:/);
  await tap(/^Huila/);
  const grind = page.getByRole("textbox", { name: "Grind" });
  await grind.fill("2.3");
  await grind.blur();
  await tablet.change("Dose", "Less dose");
  await reach(/^Was 2.4/);
  // The yield only followed the dose.
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(2);
  await tablet.change("Yield", "More yield");
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(3);
  await look("01 setup");
  await tablet.press("Next: Brew");
  await look("02 brew");
  const made = () => workflow.service.state.current.context;
  await tablet.reachMock(() => made().grinderSetting === "2.3" && made().targetYield === 37);
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await reach(/to steam$/);
  await tap("Less milk in the drink");
  await tap("Less milk in the drink");
  await reach(/was 130g/);
  await look("03 milk");
  await tap(/^Steam settings/);
  await tap("Less flow");
  await tap("Less temperature");
  await reach(/was 160°/);
  await look("04 steam settings");
  await tablet.press("Done");

  scale.service.state.load = grams(PITCHER);
  await tablet.pass(2);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Next drink");
  await expect(box.getByRole("checkbox")).toHaveCount(6);
  await expect(box.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  const chart = page.getByRole("img", { name: "Pressure, flow and weight" });
  const place = await chart.boundingBox();
  await expect(box.getByText("4 more")).toBeVisible();
  await look("05 unsaved");
  await box.getByRole("checkbox", { name: "Milk, 130g to 120g, Flat White" }).tap();
  await box.getByRole("checkbox", { name: /^Grind, 2.4 to 2.3, Huila/ }).tap();
  await look("06 checked");
  await tap("Save");
  await expect(box.getByRole("button", { name: "Unsaved 4" })).toBeVisible();
  await look("07 saved");
  await tap("Summary");
  await look("08 summary");
  expect(await chart.boundingBox()).toEqual(place);

  await tablet.press("Next drink");
  await reach(/at 2.3$/);
});

test("one change is saved with one tap, and a hot chocolate has no shot to save", async ({ page, tablet }, info) => {
  const { machine, scale } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await tablet.change("Chocolate", "More chocolate");
  await look("01 setup");
  await tablet.press("Next: Milk");
  scale.service.state.load = grams(PITCHER);
  await tablet.pass(2);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Next drink");
  await look("02 one change");
  await tablet.press("Save to Hot Chocolate");
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  await look("03 saved");
  await tablet.press("Undo");
  await expect(page.getByRole("button", { name: "Unsaved 1" })).toBeVisible();
});

test("water that was changed goes back for the next one", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Americano");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Skip Water");
  await page.getByRole("button", { name: "Less amount" }).tap();
  await tablet.press("All settings");
  await page.getByRole("button", { name: "More temperature" }).tap();
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(2);
  await attach(page, info, "01 water");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Done");
  await tablet.press("Skip Water");
  await expect(page.getByRole("checkbox", { name: /^Water/ })).toHaveCount(2);
  await attach(page, info, "02 summary");
  await tablet.press("Next drink");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Skip Water");
  await expect(page.getByRole("img", { name: "not saved" })).toHaveCount(0);
});

test("a Flat White with less milk becomes a drink with a name, and is made again", async ({ page, tablet }, info) => {
  const { machine, scale } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.goOnToMilk();
  await tablet.reach(() =>
    page
      .getByText(/to steam$/)
      .first()
      .isVisible(),
  );
  await tap("Less milk in the drink");
  await page.getByRole("button", { name: /^Steam settings/ }).tap();
  await tap("Less flow");
  await tablet.press("Done");
  scale.service.state.load = grams(PITCHER);
  await tablet.pass(2);
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Tap Stop to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Next drink");
  const box = page.getByRole("region", { name: "Flat White" });
  const newDrink = page.getByRole("button", { name: "+ New drink" });
  await box.getByRole("checkbox", { name: /^Steam flow/ }).tap();
  await expect(newDrink).toHaveCount(0);
  await box.getByRole("checkbox", { name: "Milk, 130g to 125g, Flat White" }).tap();
  await look("01 checked");
  await newDrink.tap();
  await page.getByRole("textbox", { name: "Name" }).fill("Flatter White");
  await look("02 named");
  await tap("Add");
  const made = page.getByRole("region", { name: "Flatter White" });
  await expect(made.getByRole("button", { name: "Unsaved 1" })).toBeVisible();
  await made.getByRole("checkbox", { name: /^Steam flow/ }).tap();
  await look("03 added");
  await tablet.press("Next drink");
  await expect(page.getByRole("button", { name: /Flatter White/ })).toBeVisible();
  await look("04 the next one");
});

test("a row that's cut off counts as one more", async ({ page, tablet }, info) => {
  const { coffees, machine, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  Object.assign(workflow.service.state.current.context, { grinderSetting: "2.4" });
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Espresso");
  await tap(/^Coffee:/);
  await tap(/^Huila/);
  const grind = page.getByRole("textbox", { name: "Grind" });
  await grind.fill("2.3");
  await grind.blur();
  await tablet.change("Dose", "Less dose");
  await tablet.change("Yield", "More yield");
  await tablet.change("Temperature", "More temperature");
  await tablet.press("Next: Brew");
  await tablet.reachMock(() => workflow.service.state.current.context?.targetYield === 37);
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  const rows = page.getByRole("region", { name: "Espresso" }).getByRole("checkbox");
  await expect(rows).toHaveCount(4);
  await attach(page, info, "four changes");
  // The third is cut off, and the fourth is out of sight.
  await expect(page.getByText("2 more", { exact: true })).toBeVisible();
  await rows.last().scrollIntoViewIfNeeded();
  await expect(page.getByText(/^\d more$/)).toHaveCount(0);
});
