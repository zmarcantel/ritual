// Drinks with something after the shot, or without one.

import type { Simulation } from "../mock/simulate.ts";
import { grams } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test, type Tablet } from "./fixtures.ts";

const PITCHER = 312;

/** From Setup to when the shot is done, and its cup is taken off. */
async function brew(tablet: Tablet, { machine, scale }: Simulation, beforeCupIsOff?: () => Promise<void>) {
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reach(async () => (await tablet.weight()) > 15);
  await tablet.reachText("Start over");
  await beforeCupIsOff?.();
  scale.service.state.load = grams(0);
  await tablet.pass(1);
}

test("an espresso by mistake becomes a flat white with a tap on Milk", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  const milk = page.getByRole("button", { name: /^\S* ?Milk \S/ });
  await chooseDrink(page, "Flat White");
  await expect(milk).toBeDisabled();
  await chooseDrink(page, "Espresso");
  await tablet.press("Next: Brew");
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  await chooseDrink(page, "Flat White");
  await expect(page.getByText("You just pulled an Espresso.")).toBeVisible();
  await expect(milk).toBeEnabled();
  const offer = page.getByRole("button", { name: "Convert last shot", exact: true });
  const next = page.getByRole("button", { name: "Next: Brew", exact: true });
  const [theNext, theOffer] = [(await next.boundingBox())!, (await offer.boundingBox())!];
  expect(theOffer.y + theOffer.height / 2).toBeCloseTo(theNext.y + theNext.height / 2, 0);
  expect(theOffer.x + theOffer.width).toBeLessThan(theNext.x);
  await attach(page, info, "an espresso to use");
  await tablet.look("light");
  await attach(page, info, "an espresso to use, in light");
  await tablet.look("dark");
  expect(await cutOff(page)).toEqual([]);
  await expect(page.getByText("Rate the last Espresso?")).toBeVisible();
  await milk.tap();
  await tablet.reachText("Swap the cup for the empty pitcher");
  await attach(page, info, "its milk");
  // It's a part of this drink again, which isn't finished.
  await expect(page.getByText("Rate the last Espresso?")).toHaveCount(0);
  await page.getByRole("button", { name: /Brew \d/ }).tap();
  await page.getByRole("button", { name: /^Flat White 18g/ }).tap();
  await expect(page.getByText("Rate the last Espresso?")).toHaveCount(0);
  expect(await cutOff(page)).toEqual([]);
});

test("a flat white, from the drinks to the summary", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  const { machine, scale, workflow } = decaid;
  const place = async (weight: number) => {
    scale.service.state.load = grams(weight);
    await tablet.pass(2);
  };
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await look("01 setup");
  await brew(tablet, decaid, async () => {
    await tablet.pass(3);
    await expect(page.getByText("Lift the cup when it's done dripping")).toBeVisible();
    await look("01 dripping");
    // Somebody can go on before the cup is off, such as to steam first.
    await tablet.press("Next: Milk");
    // The coffee isn't milk, and isn't the pitcher.
    await tablet.reachText("Swap the cup for the empty pitcher");
    await tablet.pass(2);
    await expect(page.getByText("Swap the cup for the empty pitcher")).toBeVisible();
    await expect(page.getByText("on the scale")).toHaveCount(0);
    // It's the longest one, and a second line would cover what's below it.
    const heading = page.getByText("Swap the cup for the empty pitcher");
    expect(await heading.evaluate((words) => words.getClientRects().length)).toBe(1);
    await look("01a the cup is still there");
  });
  await tablet.reachText("Empty pitcher on the scale");
  await look("02 milk");
  await page.getByRole("button", { name: /Brew \d/ }).tap();
  await look("02a back to brew");
  await page.getByRole("button", { name: /^Flat White 18g/ }).tap();
  await look("02b back to setup");
  await tablet.press("Back to Milk");
  await tablet.press("Start over");
  await look("02c start over");
  await tablet.press("Keep going");

  await place(PITCHER);
  await tablet.reachText("Is this the empty pitcher?");
  await look("03 pitcher");
  const zeroed = page.waitForResponse(/scale\/tare$/);
  await tablet.press("Yes, zero it");
  await zeroed;
  await tablet.pass(1);
  await tablet.reachText("160g to go");
  scale.service.state.load = grams(PITCHER + 77);
  await tablet.pass(1);
  await tablet.reachText("83g to go");
  await look("04 pouring");
  await place(PITCHER + 110);
  await tablet.reachText("Under 160g may be too shallow to steam well");
  await look("04a too little");
  await place(PITCHER + 163);
  await tablet.reachText("Lift the pitcher");
  await expect(page.getByText("On target").first()).toBeVisible();
  await look("05 on target");
  await place(PITCHER + 170);
  await tablet.reachText("10g over");
  await look("06 fitted");
  await tablet.change("Steam time", "Less steam time");
  await tablet.press("Fine-tuning");
  await expect(page.getByText("for all drinks with Whole Milk")).toBeVisible();
  await look("07 every drink");
  await tablet.press("Only for Flat White");
  await expect(page.getByRole("button", { name: "Use for all drinks" })).toBeVisible();
  await tablet.press("Undo");
  await expect(page.getByRole("button", { name: "Make 170g the minimum" })).toBeVisible();
  await expect(page.getByText("That's 155ml, or 5.3 fl oz")).toBeVisible();
  await tablet.press("Change");
  await look("08 the milk's steam");
  await tablet.press("Back");
  await tablet.look("light");
  await look("08a fine-tuning, light");
  await tablet.look("dark");
  await tablet.press("Close");

  await tablet.reachMock(() => workflow.service.state.current.steamSettings.duration === 37);
  scale.service.state.load = grams(0);
  await tablet.pass(2);
  await expect(page.getByText("estimate for 170g of Whole Milk").first()).toBeVisible();
  await expect(page.getByText("Stops by itself at 37s")).toBeVisible();
  await look("09 lifted");
  machine.service.tapGroupHead("steam");
  await tablet.reachStatus("Steaming");
  await tablet.reach(() => page.getByText(/^9s$/).first().isVisible());
  await tablet.stop();
  await tablet.reachText("Stopped early");
  await expect(page.getByText(/^Tap Steam again for the other 2\ds$/)).toBeVisible();
  await look("10 stopped");
  // Only the rest of it.
  await tablet.reachMock(() => workflow.service.state.current.steamSettings.duration < 37);
  machine.service.tapGroupHead("steam");
  await tablet.reachText("On time");
  await look("11 on time");
  await tablet.reachStatus("Tap Stop to purge");
  await expect(page.getByRole("button", { name: "Stop to purge", exact: true })).toBeVisible();
  await look("11a tap to purge");
  machine.service.tapGroupHead("steam");
  await tablet.reachText("Purging the wand");
  await look("11b purging");
  await tablet.reachText("Pour the milk into the cup");
  await expect(page.getByRole("list", { name: "In the pitcher" })).toBeVisible();
  await look("11c to pour");
  await tablet.press("Finish");
  await tablet.reachText("Next drink");
  await look("12 summary");
  // Decaid only keeps the shot, so Ritual notes the rest with it.
  const noted = () => decaid.history.service.state.shots.get("shot-1")?.annotations?.extras;
  await tablet.reachMock(() => JSON.stringify(noted())?.includes("poured") === true);
  expect(noted()).toMatchObject({
    ritual: {
      drink: { kind: "flatWhite", name: "Flat White", milk: { name: "Whole", poured: 170 }, water: null },
    },
  });
});

test("what's in the pitcher in the end, for each drink", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  const layers = page.getByRole("list", { name: "In the pitcher" }).getByRole("listitem");
  const toPour = async (drink: string) => {
    await tablet.reachText("Next: Brew");
    await chooseDrink(page, drink);
    await brew(tablet, decaid);
    await tablet.pass(1);
    decaid.machine.service.tapGroupHead("steam");
    await tablet.reachText("On time");
    await tablet.stop();
    await tablet.reachText("Pour the milk into the cup");
    await attach(page, info, drink);
    await tablet.look("light");
    await attach(page, info, `${drink}, light`);
    await tablet.look("dark");
    expect(await cutOff(page)).toEqual([]);
  };
  // As planned, because nobody has weighed it.
  await toPour("Cappuccino");
  await expect(layers).toHaveText(["Foam", "Milk", "Stays in"]);
  await tablet.press("Finish");
  await tablet.press("Next drink");
  await toPour("Latte");
  await expect(layers).toHaveText(["Foam", "Milk"]);
});

test("the cup is put back before the milk, and the scale is still right", async ({ page, tablet }, info) => {
  const { machine, scale } = await tablet.open("normalShot");
  const CUP = 261;
  const LIGHT_PITCHER = 201;
  const place = async (weight: number) => {
    scale.service.state.load = grams(weight);
    await tablet.pass(2);
  };
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Flat White");
  await tablet.press("Next: Brew");
  await tablet.reach(async () => !Number.isNaN(await tablet.weight()));
  scale.service.state.load = grams(CUP);
  // With the button on the scale.
  scale.service.tare();
  await tablet.reach(async () => (await tablet.weight()) === 0);
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next: Milk");
  await tablet.pass(1);
  const full = scale.service.state.load;

  // Off for a moment, such as to fill the tank, and back again.
  await place(0);
  await expect(page.getByText("Empty pitcher on the scale")).toBeVisible();
  await look("1 cup off");
  await place(full);
  await expect(page.getByText("Swap the cup for the empty pitcher")).toBeVisible();
  await place(0);
  await place(LIGHT_PITCHER);
  await expect(page.getByText("Is this the empty pitcher?")).toBeVisible();
  // The scale is below 0, so the band has no number that the scale doesn't have.
  await look("2 pitcher on");
  await tablet.press("Yes, zero it");
  // The scale only hears of it a moment later. It's below 0 until then, and Zero is there.
  await expect(page.getByText("Zeroing")).toBeVisible();
  await tablet.reach(async () => (await page.getByRole("button", { name: "Zero", exact: true }).count()) === 0);
  await tablet.pass(1);
  await expect(page.getByText("160g to go").first()).toBeVisible();
  await place(LIGHT_PITCHER + 160);
  await expect(page.getByText("On target").first()).toBeVisible();
  await look("3 on target");
});

test("an americano", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Americano");
  await brew(tablet, decaid);
  await tablet.reachText("Skip Water");
  await attach(page, info, "1 water");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("All settings");
  await attach(page, info, "2 settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Done");
  await tablet.reachMock(() => decaid.workflow.service.state.current.hotWaterData.volume === 150);
  decaid.machine.service.tapGroupHead("hotWater");
  await tablet.reach(() => page.getByText(/^2\.\doz$/).isVisible());
  await attach(page, info, "3 pouring");
  expect(await cutOff(page)).toEqual([]);
  await tablet.reachText("Next drink");
  await attach(page, info, "4 summary");
  expect(await cutOff(page)).toEqual([]);
});

test("a hot chocolate has no shot, and its milk can be skipped", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await attach(page, info, "1 chocolate");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("button", { name: "Milk: Whole. Change" }).tap();
  await attach(page, info, "2 milks");
  await tablet.press("Add a milk");
  await tablet.press("Barista Oat");
  await attach(page, info, "3 a milk");
  await tablet.press("Add");
  await tablet.press("Next: Milk");
  await tablet.reachText("Empty pitcher on the scale");
  await expect(page.getByRole("button", { name: "Milk: Barista Oat. Change" })).toBeVisible();
  await page.getByRole("button", { name: "Steam", exact: true }).tap();
  await tablet.reachText("Hot Chocolate, Barista Oat Milk");
  await attach(page, info, "4 the Steam tab");
  await page.getByRole("button", { name: "Drinks", exact: true }).tap();
  await tablet.press("Skip Milk");
  await tablet.reachText("Next drink");
  await attach(page, info, "5 summary");
  expect(await cutOff(page)).toEqual([]);
});

test("a milk is calibrated, and somebody who stops early is asked about it", async ({ page, tablet }, info) => {
  const { machine, scale, workflow } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await tablet.press("Next: Milk");
  await tablet.reachText("Empty pitcher on the scale");
  await tablet.press("Fine-tuning");
  await expect(page.getByText("The time is an estimate")).toBeVisible();
  await look("0 not calibrated");
  await tablet.press("Close");
  await page.getByRole("button", { name: "Milk: Whole. Change" }).tap();
  await page.getByRole("button", { name: "Edit" }).first().tap();
  await page.getByRole("button", { name: /less weight of 1ml/i }).tap();
  await expect(page.getByRole("dialog").getByText("1.02g")).toBeVisible();
  await look("1 edit");
  await page.getByRole("dialog").getByRole("button", { name: "Save and calibrate" }).tap();
  scale.service.state.load = grams(PITCHER);
  await tablet.reach(() => page.getByRole("dialog").getByText("312g").isVisible());
  await look("2 the pitcher");
  await tablet.press("Zero it");
  await tablet.reachText("Add about 120g of Whole Milk");
  scale.service.state.load = grams(PITCHER + 122);
  await tablet.reach(() => page.getByRole("dialog").getByText("122g").isVisible());
  await look("3 the milk");
  await tablet.press("Next");
  await tablet.reachMock(() => workflow.service.state.current.steamSettings.duration === 120);
  await expect(page.getByText("What does it say now?")).toBeVisible();
  await page.getByRole("button", { name: "More temperature before steaming" }).tap();
  await expect(page.getByRole("button", { name: "Yes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await look("4 ready");
  machine.service.tapGroupHead("steam");
  await tablet.reach(() => page.getByRole("dialog").getByText("21s").isVisible());
  await look("5 steaming");
  await tablet.stop();
  await tablet.reachText("What was the highest temperature?");
  await look("6 the result");
  await tablet.press("Save");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tablet.reachText("Empty pitcher on the scale");
  await tablet.press("Fine-tuning");
  await expect(page.getByText("The time is calibrated")).toBeVisible();
  await tablet.press("Close");

  for (const drink of [1, 2, 3]) {
    await tablet.reachMock(() => workflow.service.state.current.steamSettings.duration < 60);
    machine.service.tapGroupHead("steam");
    await tablet.reach(() =>
      page
        .getByText(/^2[5-7]s$/)
        .first()
        .isVisible(),
    );
    await tablet.stop();
    await tablet.reachText("Finish");
    await tablet.press("Finish");
    await tablet.reachText("Next drink");
    if (drink === 3) break;
    await tablet.press("Next drink");
    await tablet.press("Next: Milk");
  }
  await expect(page.getByText(/You stopped early 3 of the last 3 times/)).toBeVisible();
  await look("7 the offer");
});

test("without a scale, a milk is calibrated by the pitcher's lines", async ({ page, tablet }, info) => {
  const { machine, scale, workflow } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await tablet.press("Next: Milk");
  scale.service.state.connected = false;
  await tablet.reachText("Pour the milk");
  await tablet.reachText("Reconnect");
  await tablet.press("Fine-tuning");
  await tablet.press("Calibrate");
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Pour cold Whole Milk up to a line")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Reconnect scale" })).toBeVisible();
  await expect(sheet.getByText("1 of 3")).toBeVisible();
  await expect(sheet.getByRole("group", { name: "Milk in the pitcher" })).toContainText("5 fl oz");
  await look("1 up to a line");
  await sheet.getByRole("button", { name: "More milk in the pitcher" }).tap();
  await expect(sheet.getByRole("group", { name: "Milk in the pitcher" })).toContainText("5.2 fl oz");
  await tablet.press("Next");
  await expect(sheet.getByText("2 of 3")).toBeVisible();
  await tablet.reachMock(() => workflow.service.state.current.steamSettings.duration === 120);
  machine.service.tapGroupHead("steam");
  await tablet.reach(() => sheet.getByText("25s").isVisible());
  await tablet.stop();
  await tablet.reachText("What was the highest temperature?");
  await expect(sheet.getByText(/^25s for 5\.2 fl oz\. So [\d.]+ fl oz takes/)).toBeVisible();
  await expect(sheet.getByText("3 of 3")).toBeVisible();
  await look("2 the result");
  await tablet.press("Save");
  await tablet.press("Fine-tuning");
  await expect(page.getByText("The time is calibrated")).toBeVisible();
});

test("with Weigh the milk off, calibrating doesn't ask for a scale that's there", async ({ page, tablet }, info) => {
  const { store } = await tablet.open("normalShot");
  store.service.state.kept.ritual = { steamOptions: { weighsMilk: false } };
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await tablet.press("Next: Milk");
  await tablet.press("Fine-tuning");
  await tablet.press("Calibrate");
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Pour cold Whole Milk up to a line")).toBeVisible();
  await expect(sheet.getByText("You need a thermometer and a cold pitcher.", { exact: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Reconnect scale" })).toHaveCount(0);
  await attach(page, info, "up to a line, by choice");
  await tablet.press("Next");
  await expect(sheet.getByText("2 of 3")).toBeVisible();
});

test("after 15 minutes, there's a new drink with the usual milk", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Latte");
  await page.getByRole("button", { name: /^Milk: Whole/ }).tap();
  await page.getByRole("dialog").getByRole("button", { name: /^Oat/ }).tap();
  await expect(page.getByRole("button", { name: "Brew 36g (1:2)" })).toBeVisible();
  await brew(tablet, decaid);
  await tablet.reachText("Empty pitcher on the scale");
  await expect(page.getByRole("button", { name: /^Milk Oat, \d+s$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^✓?\s*Brew [\d.]+g in \d+s$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Milk: Oat/ })).toBeVisible();
  await page.clock.fastForward("14:00");
  await tablet.pass(1);
  await expect(page.getByText("Empty pitcher on the scale")).toBeVisible();
  await page.clock.fastForward("02:00");
  await tablet.pass(1);
  await tablet.reachText("Next: Brew");
  await expect(page.getByRole("button", { name: /^Drink: Latte/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Milk: Whole/ })).toBeVisible();
  await attach(page, info, "after a break");
});

test("a milk's steam is changed in the settings, and it's calibrated from there", async ({ page, tablet }, info) => {
  const { machine, scale, workflow } = await tablet.open("normalShot");
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const sheet = page.getByRole("dialog");
  const steam = () => workflow.service.state.current.steamSettings;
  await tablet.reachText("Next: Brew");
  await chooseDrink(page, "Hot Chocolate");
  await tablet.press("Next: Milk");
  await tablet.reachMock(() => steam().targetTemperature === 160);
  // From there, it opens at the milks.
  await tablet.press("Settings");
  await look("1 milks");
  await tablet.press("Edit Whole");
  await sheet.getByRole("button", { name: "Less steam temperature" }).tap();
  await look("2 edit");
  await tablet.look("light");
  await look("3 edit, light");
  await tablet.look("dark");
  await sheet.getByRole("button", { name: "Save", exact: true }).tap();
  await expect(page.getByText("To 60°, steam at 159° and 0.8ml/s")).toBeVisible();
  // The drink is about to be steamed with it, so the machine has it too.
  await tablet.reachMock(() => steam().targetTemperature === 159);

  await tablet.press("Edit Skim");
  await look("4 not the usual");
  await sheet.getByRole("button", { name: "Calibrate" }).tap();
  scale.service.state.load = grams(PITCHER);
  await tablet.reach(() => sheet.getByText("312g").isVisible());
  await tablet.press("Zero it");
  await tablet.reachText("Add about 120g of Skim Milk");
  scale.service.state.load = grams(PITCHER + 122);
  await tablet.reach(() => sheet.getByText("122g").isVisible());
  await tablet.press("Next");
  await tablet.reachMock(() => steam().duration === 120);
  machine.service.tapGroupHead("steam");
  await tablet.reach(() => sheet.getByText("21s").isVisible());
  await tablet.stop();
  await tablet.reachText("What was the highest temperature?");
  await tablet.press("Save");
  await expect(sheet).toHaveCount(0);
  // Back where it was started, for the next milk.
  await tablet.press("Edit Skim");
  await expect(sheet.getByText("Measured on your machine.")).toBeVisible();
});
