// Coffees and their bags: the Coffee tab, and choosing one for a drink.

import type { Page } from "@playwright/test";
import type { Simulation } from "../mock/simulate.ts";
import { attach, cutOff, expect, test, type Tablet } from "./fixtures.ts";

const DAY_MS = 86_400_000;
/** The page's own clock starts in 1970. */
const daysBefore = (days: number) => new Date(DAY_MS / 2 - days * DAY_MS).toISOString();

function fill({ coffees }: Simulation) {
  const add = coffees.service.add.bind(coffees.service);
  add(
    { roaster: "Northside", name: "Huila", country: "Colombia", processing: "Washed", notes: "Cherry, caramel, cocoa" },
    { weight: 250, weightRemaining: 162, roastDate: daysBefore(12) },
  );
  add({ roaster: "Northside", name: "Decaf" }, { weight: 250, weightRemaining: 14, roastDate: daysBefore(20) });
  add(
    { roaster: "Harbor", name: "Kieni", country: "Kenya", processing: "Washed", notes: "Blackcurrant, rhubarb" },
    { weight: 250, weightRemaining: 48, roastDate: daysBefore(31) },
    { weight: 250, weightRemaining: 231, roastDate: daysBefore(9) },
  );
}
const tab = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).tap();

async function pull(tablet: Tablet, { machine }: Simulation) {
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reach(async () => (await tablet.weight()) > 15);
}

test("coffees, from the tab to the drink and back", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  fill(decaid);
  await tablet.reload();
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Choose a coffee");
  await look("01 setup");
  await tab(page, "Coffee");
  await tablet.reachText("162g left");
  await page.getByRole("button", { name: /Kieni/ }).tap();
  await look("02 kieni");
  await tablet.press("Use this bag");
  await tablet.press("Make it my usual");
  await tablet.press("Brew with it");
  await tablet.reachText("Next: Brew");
  await tablet.reachMock(() => decaid.workflow.service.state.current.context.coffeeName === "Kieni");
  await look("03 setup with kieni");
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await look("04 sheet");
  await tablet.press("Close");

  const batches = () => [...decaid.coffees.service.state.batches.values()];
  await pull(tablet, decaid);
  await tablet.reach(async () => batches().some(({ weightRemaining }) => weightRemaining === 213));
  await tablet.reachText("Another Espresso");
  await look("05 summary");
  // A long name stays clear of Flush.
  decaid.coffees.service.add(
    { roaster: "Harbor", name: "Yirgacheffe Kochere Natural Reserve" },
    { weight: 250, weightRemaining: 250, roastDate: daysBefore(9) },
  );
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Yirgacheffe/ }).tap();
  await tablet.press("Use for the next drink");
  await tablet.press("Go to Drinks");
  await look("05a a long name");
  const another = (await page.getByRole("button", { name: /^Another Espresso, with Yirg/ }).boundingBox())!;
  const flush = (await page.getByRole("button", { name: "Flush", exact: true }).boundingBox())!;
  expect(another.x + another.width).toBeLessThan(flush.x);
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Huila/ }).tap();
  await tablet.press("Use for the next drink");
  await look("06 next");
  await tablet.press("Go to Drinks");
  await tablet.press("Another Espresso, with Huila");
  await tablet.reachText("Huila");
});

test("bags are added, corrected and finished, and that can be undone", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  fill(decaid);
  await tablet.reload();
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Choose a coffee");
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await page.getByRole("button", { name: /Decaf/ }).tap();
  await tablet.reachText("Only 14g left in this bag.");
  await look("01 low bag");
  await tablet.press("New bag");
  await tablet.press("1 week ago");
  await look("02 new bag");
  await tablet.press("Add");
  await tablet.reachText("New bag: the grind may need a change.");
  await look("03 fresh bag");

  await tab(page, "Coffee");
  await tablet.reachText("250g left");
  await tablet.press("Finished");
  await tablet.reachText("Finished a bag of Decaf, 250g left.");
  await look("04 undo");
  await tablet.press("Undo");
  await tablet.reachText("250g left");
  await page.getByRole("region", { name: "Decaf" }).getByRole("button", { name: "Edit" }).nth(1).tap();
  await page.getByLabel(/Left in the bag/).fill("199,5");
  await look("05 correct");
  await tablet.press("Save");
  await tablet.reachText("200g left");

  await tablet.press("Add a coffee");
  await page.getByLabel("Roaster").fill("northside");
  await page.getByLabel("Name").fill("huila");
  await tablet.reachText("You have it already");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeDisabled();
  await page.getByLabel("Roaster").fill("Harbor");
  await look("06 add");
  await tablet.press("Add");
  await expect(page.getByRole("heading", { name: "huila" })).toBeVisible();

  await page.getByRole("region", { name: "huila" }).getByRole("button", { name: "Edit" }).first().tap();
  await look("07 edit");
  await tablet.press("Remove");
  await tablet.reachText("Removed huila.");
  await page.getByRole("switch", { name: "Keep track of bags" }).tap();
  await look("08 no bags");
});

test("someone without coffees can add one", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await tablet.reachText("Add a coffee");
  await tab(page, "Coffee");
  await tablet.reachText("No coffees yet");
  await attach(page, info, "01 none");
  expect(await cutOff(page)).toEqual([]);
});
