// Rating a shot, what comes of it, and the shots of a coffee.

import type { Page } from "@playwright/test";
import type { Simulation } from "../mock/simulate.ts";
import { chooseDrink, attach, cutOff, expect, test, type Tablet } from "./fixtures.ts";

const HOUR_MS = 3_600_000;
async function open(tablet: Tablet) {
  const decaid = await tablet.open("normalShot");
  const { id } = decaid.coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  Object.assign(decaid.workflow.service.state.current.context, { grinderSetting: "2.4" });
  const add = (name: string, days: number, grind: string, dose: number, out: number, seconds: number, about: object) =>
    decaid.history.service.add({
      id: name,
      // The page's own clock starts in 1970.
      timestamp: new Date((14 - days * 24) * HOUR_MS).toISOString(),
      workflow: {
        ...decaid.workflow.service.state.current,
        context: {
          coffeeName: "Huila",
          coffeeRoaster: "Northside",
          targetDoseWeight: dose,
          targetYield: 36,
          grinderSetting: grind,
          extras: { ritual: { coffeeId: id } },
        },
      },
      annotations: { actualYield: out, extras: { ritual: { seconds, tastes: [] } }, ...about },
    });
  const tasted = (seconds: number, ...tastes: string[]) => ({ extras: { ritual: { seconds, tastes } } });
  add("a", 4, "2.6", 18.5, 37.2, 20, {
    enjoyment: 4,
    espressoNotes: "Gushed at the end, and splashed all over the cup",
    ...tasted(20, "sour"),
  });
  add("b", 3, "2.5", 18, 35.8, 23, { enjoyment: 4, ...tasted(23, "sour", "thin") });
  add("c", 2, "2.5", 18, 36.1, 24, { enjoyment: 6, ...tasted(24, "sour") });
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  return decaid;
}
const tap = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).tap();
async function pull(tablet: Tablet, { machine }: Simulation) {
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("How was it?");
}

test("a shot is rated, and what was changed is saved to the coffee", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tap(page, /^Coffee:/);
  await tap(page, /^Huila/);
  await tablet.reachText("Last one was sour. Finer, hotter or more yield can help.");
  await look("01 last taste");
  await page.getByRole("textbox", { name: "Grind" }).fill("2.3");
  await page.getByRole("textbox", { name: "Grind" }).blur();
  await tablet.reachMock(() => decaid.workflow.service.state.current.context.grinderSetting === "2.3");
  await pull(tablet, decaid);
  await tablet.press("Summary");
  await tablet.reachText("last 24s");
  await look("02 how was it");
  await tap(page, "3 stars");
  await tap(page, "Sour");
  await look("03 sour");
  await tap(page, "5 stars");
  await tap(page, "Sour");
  await page.getByRole("textbox", { name: "Notes" }).fill("Sweet, cocoa");
  await tablet.press("Unsaved 1");
  await look("04 save");
  await tablet.press("Save to Huila");
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  const saved = () => decaid.history.service.state.shots.get("shot-1")?.annotations;
  await tablet.reachMock(() => saved()?.enjoyment === 10 && saved()?.espressoNotes === "Sweet, cocoa");

  await tap(page, "Coffee");
  await tablet.reachText("18g at 2.3, 36g out, 90°");
  await tap(page, "Shots");
  await expect(page.getByRole("row")).toHaveCount(5);
  await look("05 shots");
  await tap(page, /Gushed/);
  await look("06 a long note");
});

test("a drink that wasn't rated is asked about, now or while the next one pours", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tap(page, /^Coffee:/);
  await tap(page, /^Huila/);
  await chooseDrink(page, "Flat White");
  await chooseDrink(page, "Espresso");
  await pull(tablet, decaid);
  await tablet.press("Another Espresso");
  await tablet.reach(() => page.getByText("Rate the last Espresso?").isVisible());
  await look("01 rate the last");
  const placeOfDose = async () => (await page.getByRole("button", { name: "More dose" }).boundingBox())?.y;
  const before = await placeOfDose();
  await tablet.press("Later");
  await expect(page.getByText("Rate the last Espresso?")).toBeHidden();
  expect(await placeOfDose()).toBeCloseTo(before!, 1);
  await tablet.press("Next: Brew");
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reach(() => page.getByText("Rate the last Espresso?").isVisible());
  await look("02 while it pours");
  await tap(page, "4 stars");
  await tablet.reachMock(() => decaid.history.service.state.shots.get("shot-1")?.annotations?.enjoyment === 8);
  await expect(page.getByText("Rate the last Espresso?")).toBeHidden();
});

test("a grind that's still being typed when the shot starts is the shot's", async ({ page, tablet }) => {
  const { machine, history } = await open(tablet);
  await tap(page, /^Coffee:/);
  await tap(page, /^Huila/);
  await page.getByRole("textbox", { name: "Grind" }).fill("2.3");
  // Nobody closes the keyboard first.
  machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Pouring");
  await page.clock.runFor(1_000);
  await tablet.reachText("How was it?");
  await expect(page.getByRole("region", { name: "Espresso" }).getByText("2.3", { exact: true }).last()).toBeVisible();
  expect(history.service.state.shots.get("shot-1")?.workflow?.context?.grinderSetting).toBe("2.3");
});
