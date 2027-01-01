// The drinks from before: looking at one, rating it after all, and making it again.

import type { Simulation } from "../mock/simulate.ts";
import { attach, cutOff, expect, test, type Tablet } from "./fixtures.ts";

const HOUR_MS = 3_600_000;
/** The page's own clock starts in 1970. */
const before = (hours: number) => new Date(-hours * HOUR_MS).toISOString();
const FLAT_WHITE = {
  kind: "flatWhite",
  name: "Flat White",
  like: "flatWhite",
  milk: { id: "whole", name: "Whole", density: 1.03, inDrink: 145, poured: 160, seconds: 30 },
};

function add(
  decaid: Simulation,
  id: string,
  hours: number,
  coffee: { id: string; name: string },
  drink?: object,
  grinderSetting = "2.1",
) {
  decaid.history.service.add({
    id,
    timestamp: before(hours),
    workflow: {
      ...decaid.workflow.service.state.current,
      context: {
        coffeeName: coffee.name,
        coffeeRoaster: "Northside",
        targetDoseWeight: 19,
        targetYield: 41,
        grinderSetting,
        extras: { ritual: { coffeeId: coffee.id } },
      },
    },
    annotations: { actualYield: 41.2, extras: { ritual: { seconds: 27, tastes: [], ...(drink && { drink }) } } },
  });
}
async function open(tablet: Tablet) {
  const decaid = await tablet.open("normalShot");
  const [huila, kieni] = ["Huila", "Kieni"].map((name) => {
    const { id } = decaid.coffees.service.add({ roaster: "Northside", name }, { weight: 250 });
    return { id, name };
  });
  add(decaid, "flat white", 1, huila!, FLAT_WHITE);
  add(decaid, "plain", 30, kieni!);
  for (let index = 0; index < 45; index++) add(decaid, `older ${index}`, 200 + index * 24, huila!, FLAT_WHITE);
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  return decaid;
}

test("an earlier drink is looked at, rated, and made again", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.press("Earlier drinks");
  const about = page.getByRole("region", { name: "Earlier drink" });
  await expect(about.getByRole("heading", { name: "Flat White" })).toBeVisible();
  await expect(about.getByText("19g in, 1:2.2")).toBeVisible();
  await expect(about.getByRole("img").getByText("Weight")).toBeVisible();
  await look("01 the latest");
  await tablet.press("4 stars");
  await tablet.press("Sour");
  const saved = () => decaid.history.service.state.shots.get("flat white")?.annotations;
  await tablet.reachMock(() => saved()?.enjoyment === 8);
  await expect(page.getByRole("button", { name: /^Flat White/, pressed: true })).toContainText("4");
  // What was noted before is still there.
  expect(saved()?.extras).toMatchObject({ ritual: { seconds: 27, tastes: ["sour"], drink: FLAT_WHITE } });

  await page.getByRole("button", { name: /^Kieni/ }).tap();
  await expect(about.getByRole("heading", { name: "Kieni" })).toBeVisible();
  await expect(about.getByText("Milk", { exact: true })).toHaveCount(0);
  await look("02 without a drink");

  const rows = page.getByRole("button", { name: /41\.2g in 27s/ });
  await expect(rows).toHaveCount(30);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows).toHaveCount(47);

  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await look("03 which coffee");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Kieni/ })
    .tap();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "All coffees" }).tap();
  await expect(about.getByRole("heading", { name: "Flat White" })).toBeVisible();

  await tablet.press("Make it again");
  await expect(page.getByRole("button", { name: /^Drink: Flat White/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Coffee: Huila/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("2.1");
  await tablet.reachMock(() => decaid.workflow.service.state.current.context?.targetYield === 41);
  expect(decaid.workflow.service.state.current.context).toMatchObject({ targetDoseWeight: 19, grinderSetting: "2.1" });
  await look("04 again");
});

test("one of a coffee's shots is opened from its list, and Close goes back there", async ({ page, tablet }, info) => {
  await open(tablet);
  await tablet.press("Coffee");
  await page.getByRole("button", { name: /^Northside ?Kieni/ }).tap();
  await tablet.press("Shots");
  await page.getByRole("row").nth(1).tap();
  await expect(page.getByRole("region", { name: "Earlier drink" }).getByRole("heading")).toHaveText("Kieni");
  await expect(page.getByRole("button", { name: /^Coffee: Kieni/ })).toBeVisible();
  await attach(page, info, "of one coffee");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Close");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("row").nth(1).tap();
  await tablet.press("Make it again");
  await expect(page.getByRole("button", { name: /^Coffee: Kieni/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next: Brew" })).toBeVisible();
});

test("one whose coffee was removed is made with the coffee in use, once somebody agrees", async ({
  page,
  tablet,
}, info) => {
  const decaid = await open(tablet);
  await page.getByRole("button", { name: /^Coffee: / }).tap();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Kieni/ })
    .tap();
  await expect(page.getByRole("button", { name: /^Coffee: Kieni/ })).toBeVisible();
  const grind = page.getByRole("textbox", { name: "Grind" });
  await grind.fill("3.3");
  await grind.blur();
  await tablet.reachMock(() => decaid.workflow.service.state.current.context?.grinderSetting === "3.3");
  add(decaid, "of a removed one", 0.5, { id: "gone", name: "Kenya" }, FLAT_WHITE, "1.7");
  await tablet.press("Earlier drinks");
  const about = page.getByRole("region", { name: "Earlier drink" });
  await expect(about.getByText(/^Kenya, /)).toBeVisible();

  const dialog = page.getByRole("dialog", { name: "Kenya was removed" });
  await tablet.press("Make it again");
  await expect(dialog.getByText("Make it with Kieni, the coffee you're using now?")).toBeVisible();
  await attach(page, info, "with another coffee");
  await tablet.press("Cancel");
  await expect(dialog).toHaveCount(0);
  await expect(about).toBeVisible();

  await tablet.press("Make it again");
  await tablet.press("Use Kieni");
  await expect(page.getByRole("button", { name: /^Drink: Flat White/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Coffee: Kieni/ })).toBeVisible();
  await tablet.reachMock(() => decaid.workflow.service.state.current.context?.targetYield === 41);
  expect(decaid.workflow.service.state.current.context).toMatchObject({ targetDoseWeight: 19 });
  expect(decaid.workflow.service.state.current.context?.grinderSetting).not.toBe("1.7");
  await expect(grind).not.toHaveValue("1.7");
});

test("a shot that's started at the group head has the screen", async ({ page, tablet }) => {
  const { machine } = await open(tablet);
  await tablet.press("Earlier drinks");
  machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Pouring");
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make it again" })).toHaveCount(0);
});

test("without any drinks it says so", async ({ page, tablet }) => {
  await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await tablet.press("Earlier drinks");
  await expect(page.getByText("No drinks yet.")).toBeVisible();
  await tablet.press("Close");
  await expect(page.getByRole("button", { name: "Next: Brew" })).toBeVisible();
});
