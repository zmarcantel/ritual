// Coffees and their bags: the Coffee tab, and choosing one for a drink.

import type { Locator, Page } from "@playwright/test";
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
  // Nobody chose one, so it's the first by roaster.
  await tablet.reachText("48g left");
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
  await tablet.reachText("Next drink");
  await look("05 summary");
  // A long name still fits.
  decaid.coffees.service.add(
    { roaster: "Harbor", name: "Yirgacheffe Kochere Natural Reserve" },
    { weight: 250, weightRemaining: 250, roastDate: daysBefore(9) },
  );
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Yirgacheffe/ }).tap();
  await tablet.press("Use for the next drink");
  await look("06 next");
  await tablet.press("Go to Drinks");
  await tablet.reachText("Next: Brew");
  await look("07 a long name");
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Huila/ }).tap();
  await tablet.press("Brew with it");
  await tablet.reachText("Next: Brew");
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
  const middle = async (place: Locator) => {
    const { y, height } = (await place.boundingBox())!;
    return y + height / 2;
  };
  const line = await middle(page.getByText("Only 14g left in this bag."));
  expect(Math.abs(line - (await middle(page.getByRole("button", { name: "New bag" }))))).toBeLessThan(2);
  await look("01 low bag");
  await tablet.press("New bag");
  await page.getByLabel("Roasted on, if you know").fill(daysBefore(7).slice(0, 10));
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
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).tap();
  // The same name can only be another bag.
  const again = page.getByRole("dialog", { name: "You have it already" });
  await expect(again.getByRole("button", { name: /^Yes|^No/ })).toHaveCount(1);
  await tablet.press("Back");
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

test("a long list has what's brewed last and the most first, then all by roaster, and adding one is always in view", async ({
  page,
  tablet,
}, info) => {
  const { coffees, history } = await tablet.open("normalShot");
  const brew = (times: number, coffeeName: string, coffeeRoaster: string, days: number) => {
    for (let shot = 0; shot < times; shot++) {
      const id = `${coffeeName} ${shot}`;
      history.service.add({ id, timestamp: daysBefore(days), workflow: { context: { coffeeName, coffeeRoaster } } });
    }
  };
  const all = [
    ["Proud Mary", "Humbler"],
    ["Onyx", "Tropical Weather"],
    ["Kona Coffee Purveyors", "Kona Espresso"],
    ["Creature Coffee", "Flirty Bird"],
    ["Airship", "Black Apple"],
    ["Onyx", "Geometry"],
    ["Rogue Wave", "Rogue Espresso"],
  ] as const;
  for (const [roaster, name] of all) coffees.service.add({ roaster, name }, { weight: 340, weightRemaining: 160 });
  brew(3, "Kona Espresso", "Kona Coffee Purveyors", 20);
  brew(4, "Flirty Bird", "Creature Coffee", 3);
  brew(2, "Rogue Espresso", "Rogue Wave", 5);
  brew(1, "Black Apple", "Airship", 25);
  brew(5, "Geometry", "Onyx", 28);
  brew(9, "Humbler", "Proud Mary", 40);
  await tablet.reload();
  const recently = ["Flirty Bird", "Rogue Espresso", "Kona Espresso"];
  const most = ["Geometry", "Black Apple"];
  const order = [
    ...recently,
    ...most,
    "Black Apple",
    "Flirty Bird",
    "Kona Espresso",
    "Geometry",
    "Tropical Weather",
    "Humbler",
    "Rogue Espresso",
  ];
  const listed = async () => {
    const rows = await page.locator("button[aria-pressed] b").allTextContents();
    return rows.filter((name) => order.includes(name));
  };
  await tablet.reachText("Choose a coffee");
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await tablet.reachText("Most brewed");
  await attach(page, info, "01 choosing");
  expect(await listed()).toEqual(order);
  await tablet.press("Close");

  await tab(page, "Coffee");
  await tablet.reachText("Most brewed");
  await attach(page, info, "02 tab");
  expect(await listed()).toEqual(order);
  await expect(page.getByRole("button", { name: "Add a coffee" })).toBeInViewport({ ratio: 0.99 });
});

test("a name like one that's there is asked about, and the older coffees can get the new one", async ({
  page,
  tablet,
}, info) => {
  const { coffees } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside Coffee", name: "Huila" }, { weight: 250, weightRemaining: 5 });
  coffees.service.add({ roaster: "Northside Coffee", name: "Decaf" }, { weight: 250 });
  await tablet.reload();
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const add = () => page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).tap();
  const beans = () => [...coffees.service.state.beans.values()].map(({ roaster, name }) => `${roaster}: ${name}`);
  await tab(page, "Coffee");
  await tablet.press("Add a coffee");
  await page.getByLabel("Roaster").fill("nor");
  await look("01 suggested");
  const options = page.getByRole("option");
  await options.getByText("Northside Coffee").tap();
  await expect(page.getByLabel("Roaster")).toHaveValue("Northside Coffee");
  await expect(options).toHaveCount(0);
  await page.getByLabel("Name").fill("hu");
  await expect(options).toHaveText(["Huila"]);
  // Kobalte notices taps from a moment after the list opened, and the page's clock stands still.
  await page.clock.runFor(100);
  // A tap beside the list closes it, and Escape closes the list and not the form.
  await page.getByRole("heading", { name: "Add a coffee" }).tap();
  await expect(options).toHaveCount(0);
  await page.getByLabel("Name").fill("hui");
  await expect(options).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(page.getByLabel("Name")).toHaveValue("hui");
  // With the keys.
  await page.getByLabel("Name").fill("h");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toHaveValue("Huila");

  await page.getByLabel("Roaster").fill("Northside Coffee Co");
  await page.getByLabel("Name").fill("Huila Espresso");
  await add();
  const roaster = page.getByRole("dialog", { name: "Is it the same roaster?" });
  await expect(roaster.getByText("As on Decaf and Huila")).toBeVisible();
  await look("02 roaster");
  // Nothing is saved before the last answer.
  await tablet.press("Back");
  await add();
  await roaster.getByRole("button", { name: /^Yes, change it/ }).tap();
  await tablet.press("Done");
  await expect(page.getByRole("dialog", { name: "Is it the same coffee?" })).toBeVisible();
  await look("03 coffee");
  expect(beans().sort()).toEqual(["Northside Coffee: Decaf", "Northside Coffee: Huila"]);
  await tablet.press("Done");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tablet.reachMock(() => coffees.service.state.batches.size === 3);
  expect(beans().sort()).toEqual(["Northside Coffee Co: Decaf", "Northside Coffee Co: Huila"]);
  // There wasn't a dose left in the old one.
  expect([...coffees.service.state.batches.values()].filter(({ archived }) => archived)).toHaveLength(1);
});

test("another roaster in Edit can be for all of its coffees", async ({ page, tablet }, info) => {
  const { coffees } = await tablet.open("normalShot");
  fill({ coffees } as Simulation);
  await tablet.reload();
  const beans = () =>
    [...coffees.service.state.beans.values()].map(({ roaster, name }) => `${roaster}: ${name}`).sort();
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Huila/ }).tap();
  const edit = async (roaster: string) => {
    await page.getByRole("region", { name: "Huila" }).getByRole("button", { name: "Edit" }).first().tap();
    await page.getByLabel("Roaster").fill(roaster);
    await tablet.press("Save");
  };
  const question = page.getByRole("dialog", { name: "Change the roaster?" });
  await edit("Northside Co");
  await expect(question.getByRole("button", { name: /^For all/ })).toHaveAttribute("aria-pressed", "true");
  await attach(page, info, "01 for all");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Done");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(beans()).toEqual(["Harbor: Kieni", "Northside Co: Decaf", "Northside Co: Huila"]);
  await edit("Harbor");
  await expect(question.getByRole("button", { name: /^Only for Huila/ })).toHaveAttribute("aria-pressed", "true");
  await tablet.press("Done");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(beans()).toEqual(["Harbor: Huila", "Harbor: Kieni", "Northside Co: Decaf"]);
});

test("what was written about other coffees is suggested, one after another", async ({ page, tablet }, info) => {
  const { coffees } = await tablet.open("normalShot");
  fill({ coffees } as Simulation);
  await tablet.reload();
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /Decaf/ }).tap();
  await page.getByRole("region", { name: "Decaf" }).getByRole("button", { name: "Edit" }).first().tap();
  await tablet.press("More about the beans");
  const options = page.getByRole("option");
  await page.getByLabel("Country").fill("co");
  await options.getByText("Colombia").tap();
  await page.getByLabel("Country").pressSequentially(", k");
  await expect(options).toHaveText(["Kenya"]);
  await attach(page, info, "01 countries");
  expect(await cutOff(page)).toEqual([]);
  await options.getByText("Kenya").tap();
  await expect(page.getByLabel("Country")).toHaveValue("Colombia, Kenya");
  // Notes can be anything, so nothing is suggested.
  await page.getByLabel("Notes").fill("Che");
  await expect(options).toHaveCount(0);
  await tablet.press("Save");
  const decaf = () => [...coffees.service.state.beans.values()].find(({ name }) => name === "Decaf");
  await tablet.reachMock(() => decaf()?.country === "Colombia, Kenya");

  await page.getByRole("region", { name: "Decaf" }).getByRole("button", { name: "Edit" }).last().tap();
  await page.getByLabel("Roast level").tap();
  await expect(options).toHaveText(["Light", "Medium-light", "Medium", "Medium-dark", "Dark"]);
  await attach(page, info, "02 roast levels");
  await options.getByText("Medium-dark").tap();
  await expect(page.getByLabel("Roast level")).toHaveValue("Medium-dark");
});

test("someone without coffees can add one", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await tablet.reachText("Add a coffee");
  await tab(page, "Coffee");
  await tablet.reachText("No coffees yet");
  await attach(page, info, "01 none");
  expect(await cutOff(page)).toEqual([]);
});

test("a keyboard that takes half the window closes nothing", async ({ page, tablet }) => {
  const { coffees } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  coffees.service.add({ roaster: "Northside", name: "Decaf" }, { weight: 250 });
  await tablet.reload();
  // From then on it has a recipe, and the other one doesn't.
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await page.getByRole("button", { name: /Huila/ }).tap();
  const { width, height } = page.viewportSize()!;
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await tablet.press("Add a coffee");
  await page.getByLabel("Roaster").tap();
  // As on an iPad: what's left is as low as a phone.
  await page.setViewportSize({ width, height: Math.round(height * 0.45) });
  await page.getByLabel("Roaster").fill("Proud Mary");
  // For a moment, no field has the focus.
  await page.getByLabel("Name").tap();
  await page.getByLabel("Name").fill("Humbler");
  await expect(page.getByLabel("Roaster")).toHaveValue("Proud Mary");
  // A button takes the focus from the field before the keyboard is gone.
  await page.getByRole("button", { name: /^Start with the recipe of/ }).tap();
  const recipes = page.getByRole("dialog", { name: "Start with the recipe of" });
  await expect(recipes.getByRole("button", { name: /Decaf/ })).toHaveCount(0);
  await recipes.getByRole("button", { name: /Huila/ }).tap();
  await expect(page.getByLabel("Name")).toHaveValue("Humbler");
  await page.setViewportSize({ width, height });
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Humbler" })).toBeVisible();
  // Held upright, it's not the keyboard.
  await page.setViewportSize({ width: height, height: width });
  await expect(page.getByRole("button", { name: "Add a coffee" })).toHaveCount(0);
});

test("a coffee without an open bag asks for one, and can be brewed without", async ({ page, tablet }, info) => {
  const { coffees, history, machine, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" });
  await tablet.reload();
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await page.getByRole("button", { name: /Huila/ }).tap();
  await tablet.reachText("No open bag.");
  await attach(page, info, "01 no bag");
  expect(await cutOff(page)).toEqual([]);
  // Decaid keeps a shot with a bag, although nobody opened one.
  await tablet.reachMock(() => typeof workflow.service.state.current.context.beanBatchId === "string");
  const [bag] = coffees.service.state.batches.keys();
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  const shotBags = [...history.service.state.shots.values()].map(({ workflow }) => workflow?.context?.beanBatchId);
  expect(shotBags).toEqual([bag]);
  await tab(page, "Coffee");
  await expect(page.getByRole("region", { name: "Huila" }).getByText("An open bag")).toBeVisible();
  await attach(page, info, "02 one without a weight");
  await tab(page, "Drinks");
  await tablet.reachText("Next: Brew");
  await expect(page.getByText("No open bag.")).toHaveCount(0);
});

test("many coffees are sorted and filtered, in the tab and in a drink", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  fill(decaid);
  const { coffees, history, workflow } = decaid;
  const more = [
    ["Gedeb", "Ethiopia", "Natural", "Light", 5],
    ["Las Flores", "Colombia", "Anaerobic", "Light", 4],
    ["Nightfall", "Brazil", "Natural", "Dark", 3],
    ["Tarrazu", "Costa Rica", "Honey", "Medium-light", undefined],
  ] as const;
  for (const [name, country, processing, roastLevel, stars] of more) {
    const { id } = coffees.service.add(
      { roaster: "Lantern", name, country, processing },
      { weight: 250, weightRemaining: 100, roastDate: daysBefore(8), roastLevel, archived: name === "Nightfall" },
    );
    if (stars === undefined) continue;
    history.service.add({
      id: `of-${name}`,
      timestamp: daysBefore(stars),
      workflow: {
        ...workflow.service.state.current,
        context: { coffeeName: name, coffeeRoaster: "Lantern", extras: { ritual: { coffeeId: id } } },
      },
      annotations: { enjoyment: stars * 2 },
    });
  }
  await tablet.reload();
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await tablet.reachText("Choose a coffee");
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /^Sort and filter/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Sort and filter" });
  const choose = (group: string, name: string | RegExp) =>
    sheet.getByRole("group", { name: group }).getByRole("button", { name }).tap();
  await expect(sheet.getByRole("group", { name: "Rating" })).toBeVisible();
  // A bag that's finished still says how it was roasted.
  await expect(sheet.getByRole("button", { name: "Dark 1" })).toBeVisible();
  await choose("Sort by", "Best rated");
  await choose("In stock", /^Open bag/);
  await choose("Process", /^Natural/);
  await choose("Process", /^Anaerobic/);
  await expect(sheet.getByRole("button", { name: "Dark 0" })).toBeDisabled();
  await look("20 sort and filter");
  await tablet.press("Show 2 coffees");
  const cards = page.getByRole("button", { name: /^Lantern/ });
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("5 stars from 1 shot");
  await expect(page.getByRole("button", { name: /^2 of 7 coffees/ })).toContainText(
    "Best rated, open bag, natural, anaerobic",
  );
  await look("21 sorted and filtered");
  await tablet.press("Clear filters");
  await expect(cards).toHaveCount(4);

  // The order stays, in every list. The filters don't.
  await tab(page, "Drinks");
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await expect(page.getByRole("button", { name: /^Sort and filter/ })).toContainText("Best rated");
  await expect(page.getByText("Lantern, 5 stars from 1 shot")).toBeVisible();
  await page.getByRole("button", { name: /^Sort and filter/ }).tap();
  await choose("In stock", /^No open bag/);
  await tablet.press("Show 1 coffee");
  await look("22 in a drink");
  await page.getByRole("button", { name: /^Nightfall/ }).tap();
  await expect(page.getByRole("button", { name: /^Coffee: Nightfall/ })).toBeVisible();
});

test("many roasters and countries get more lines, and then all of it scrolls", async ({ page, tablet }, info) => {
  const { coffees } = await tablet.open("normalShot");
  const places = ["Bolivia", "Brazil", "Burundi", "Colombia", "Costa Rica", "Ecuador", "El Salvador", "Ethiopia"];
  const more = [
    "Guatemala",
    "Honduras",
    "India",
    "Indonesia",
    "Kenya",
    "Mexico",
    "Nicaragua",
    "Panama",
    "Peru",
    "Yemen",
  ];
  const processes = ["Washed", "Natural", "Honey"];
  const roasts = ["Light", "Medium", "Dark"];
  for (const [index, country] of [...places, ...more].entries())
    coffees.service.add(
      { roaster: `${country} Coffee Roasters`, name: `From ${country}`, country, processing: processes[index % 3]! },
      { weight: 250, roastLevel: roasts[index % 3]!, archived: index === 0 },
    );
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  await tab(page, "Coffee");
  await page.getByRole("button", { name: /^Sort and filter/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Sort and filter" });
  const last = sheet.getByRole("group", { name: "Country" }).getByRole("button", { name: /^Yemen/ });
  await expect(last).not.toBeInViewport();
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "23 many of each");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  // Nothing goes sideways, and the button to close it is always there.
  const sideways = await sheet.evaluate(
    (element) =>
      [element, ...element.querySelectorAll("div")].filter((each) => each.scrollWidth > each.clientWidth + 1).length,
  );
  expect(sideways).toBe(0);
  await expect(sheet.getByRole("button", { name: "Show 18 coffees" })).toBeInViewport({ ratio: 0.99 });
  await attach(page, info, "24 the end of them");
});

test("a coffee from another skin has the settings of its last shot", async ({ page, tablet }, info) => {
  const { coffees, history, workflow } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  coffees.service.add({ roaster: "Northside", name: "Decaf" }, { weight: 250 });
  const now = () => workflow.service.state.current;
  const shot = (id: string, days: number, context: object) =>
    history.service.add({
      id,
      timestamp: daysBefore(days),
      workflow: { ...now(), context: { coffeeName: "Huila", coffeeRoaster: "Northside", ...context } },
      annotations: {},
    });
  // Longer ago than what counts as lately.
  shot("before", 50, { targetDoseWeight: 15, targetYield: 30, grinderSetting: "9" });
  shot("last", 40, { targetDoseWeight: 20, targetYield: 50, grinderSetting: "3.1" });
  await tablet.reload();
  await page.getByRole("banner").getByRole("button", { expanded: false }).tap();
  await tablet.press("Add a grinder");
  await page.getByLabel("Model", { exact: true }).fill("Zero");
  await tablet.press("Add");
  await tablet.press("Close");
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await expect(page.getByRole("button", { name: /Huila.*20g, 1:2\.5/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Decaf.*no settings yet/ })).toBeVisible();
  await attach(page, info, "01 list");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("button", { name: /Huila/ }).tap();
  await tablet.reachMock(() => now().context?.targetDoseWeight === 20 && now().context?.grinderSetting === "3.1");
  expect(now().context?.targetYield).toBe(50);
  // It's from a shot that doesn't say what it was ground with.
  await tablet.reachText("Nobody noted the grinder. 3.1 is only a guess.");
  await attach(page, info, "02 setup");
  expect(await cutOff(page)).toEqual([]);
});
