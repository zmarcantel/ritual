// Ritual and Streamline trade recipes in a real Decaid, by tapping in Streamline as a person would. Both Streamline and DYE2 update
// themselves, so when this fails, it's most likely a change of theirs. `npm run recipes` has what needs no screen.

import { expect, test, type Locator, type Page } from "@playwright/test";
import { createTransport } from "../../src/decaid/transport.ts";
import { grindOf } from "../../src/station/grind-of.ts";
import { createSharedRecipes, type RecipeToShare, type SharedRecipeId } from "../../src/station/shared-recipes.ts";
import { WELCOMED_KEY } from "../../src/screens/welcomed.ts";
import type { WorkflowRequest } from "../../.decaid/rest.ts";
import { ask, connectSimulatedDevices, fetchAsApp, forgetKept, HOST, kept, request } from "./decaid.ts";

const DYE2 = "dye2.reaplugin";
const RECIPES = `/store/${DYE2}/recipes`;
const OURS = "ritual-morning" as SharedRecipeId;
const OTHER = "ritual-evening" as SharedRecipeId;
/** Streamline opens a recipe's menu when it's held this long. */
const HOLD_MS = 1_200;

const transport = createTransport({ http: `http://${HOST}`, ws: `ws://${HOST}` });
const recipes = createSharedRecipes(transport);
const ours = async () => (await recipes.ask())?.find(({ id }) => id === OURS);
const workflow = () => ask<WorkflowRequest>("GET", "/workflow");

async function useSkin(skinId: string): Promise<string> {
  await ask("PUT", "/webui/skins/default", { skinId });
  await ask("POST", "/webui/server/stop");
  await ask("POST", "/webui/server/start");
  const { port } = await ask<{ port: number }>("GET", "/webui/server/status");
  return `http://localhost:${port}`;
}

let putBack: () => Promise<void>;
test.beforeAll(async () => {
  globalThis.fetch = fetchAsApp as typeof fetch;
  // A Decaid that's new, as on GitHub, still has to download it.
  await expect.poll(async () => (await request("GET", "/webui/skins/streamline.js")).status).toBe(200);
  const theirs = await request("GET", RECIPES);
  const before = await workflow();
  const plugins = await ask<{ id: string; autoLoad: boolean }[]>("GET", "/plugins");
  const wasOn = plugins.find(({ id }) => id === DYE2)!.autoLoad;
  const { id: bean } = await ask<{ id: string }>("POST", "/beans", { roaster: "Ritual", name: "Shared coffee" });
  putBack = async () => {
    if (theirs.status === 200) await ask("POST", RECIPES, theirs.body);
    else await request("DELETE", RECIPES);
    await ask("PUT", "/workflow", before);
    await ask("DELETE", `/beans/${bean}`);
    await ask("POST", `/plugins/${DYE2}/${wasOn ? "enable" : "disable"}`);
    process.env.SKIN_URL = await useSkin("ritual");
  };
  await connectSimulatedDevices();
  await ask("PUT", "/machine/state/idle");
  await ask("POST", "/settings", { gatewayMode: "tracking" });
  await ask("POST", RECIPES, []);
  await ask("POST", `/plugins/${DYE2}/enable`);
  const context = { coffeeName: "Shared coffee", coffeeRoaster: "Ritual", beanBatchId: null, targetDoseWeight: 18 };
  await ask("PUT", "/workflow", { context: { ...context, targetYield: 36, grinderSetting: "2.4" } });
});
test.afterAll(async () => {
  await putBack();
  transport.close();
});

async function openStreamline(page: Page, url: string): Promise<void> {
  // Its recipes are off until somebody turns them on.
  await page.addInitScript(() => localStorage.setItem("streamline.dye2Enabled", "true"));
  await page.goto(url);
  await page.locator("#dye-toggle-R").click();
}
/** Chooses something from the menu of a recipe's button. */
async function choose(page: Page, button: Locator, item: string): Promise<void> {
  const inMenu = page.getByText(item);
  // Streamline draws its buttons again once it has read the recipes, and one that's being held then is gone.
  await expect(async () => {
    await button.hover();
    await page.mouse.down();
    await page.waitForTimeout(HOLD_MS);
    await page.mouse.up();
    await expect(inMenu).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await inMenu.click();
}

test("Streamline brews Ritual's recipe, and Ritual sees what's changed there", async ({ page }) => {
  const { profile } = await workflow();
  const recipe: RecipeToShare = {
    id: OURS,
    name: "Morning Flat White",
    values: {
      coffee: { name: "Shared coffee", roaster: "Ritual", bagId: undefined },
      grinder: undefined,
      profile: profile as RecipeToShare["values"]["profile"],
      dose: 18.3,
      targetYield: 37.5,
      grind: "2.3",
      steam: { temperature: 160, flow: 0.8, seconds: 31 },
      water: undefined,
    },
    ritual: { drink: "flatWhite", adds: "milk", milk: { id: "whole", grams: 130 }, style: undefined },
  };
  expect(await recipes.save(recipe)).toEqual({ type: "done" });
  expect(
    await recipes.save({ ...recipe, id: OTHER, name: "Evening", values: { ...recipe.values, grind: "2.8" } }),
  ).toEqual({ type: "done" });
  // Ritual doesn't choose a place for them. Somebody does that in DYE2.
  const rows = await ask<{ id: string }[]>("GET", RECIPES);
  await ask(
    "POST",
    RECIPES,
    rows.map((row) => ({ ...row, stripSlot: row.id === OURS ? 1 : 2 })),
  );

  await openStreamline(page, await useSkin("streamline.js"));
  const button = page.getByRole("button", { name: /Morning Flat White/ });
  await button.click();
  await expect.poll(workflow).toMatchObject({
    context: { targetDoseWeight: 18.3, targetYield: 37.5, grinderSetting: "2.3", coffeeName: "Shared coffee" },
    steamSettings: { targetTemperature: 160, duration: 31, flow: 0.8 },
  });
  expect(await ours()).toMatchObject({ isChangedElsewhere: false });

  // Only what's changed there is different.
  await page.locator("#grind-plus").click();
  await expect.poll(async () => (await workflow()).context?.grinderSetting).not.toBe("2.3");
  // It writes "2.40".
  const grind = grindOf((await workflow()).context?.grinderSetting);
  await choose(page, button, "Save changes");
  await expect.poll(ours).toMatchObject({ isChangedElsewhere: true, values: { grind } });
  expect(await ours()).toMatchObject({
    name: recipe.name,
    ritual: recipe.ritual,
    values: { coffee: recipe.values.coffee, dose: 18.3, targetYield: 37.5, steam: recipe.values.steam },
  });

  // Ritual's side is chosen, and Streamline brews that. A tap on the recipe that's already chosen does nothing there, so that it
  // never undoes a change, so another comes first.
  expect(await recipes.save(recipe)).toEqual({ type: "done" });
  await page.reload();
  await page.locator("#dye-toggle-R").click();
  const nowGrind = async () => grindOf((await workflow()).context?.grinderSetting);
  await page.getByRole("button", { name: /Evening/ }).click();
  await expect.poll(nowGrind).toBe("2.8");
  await button.click();
  await expect.poll(nowGrind).toBe("2.3");
  expect(await ours()).toMatchObject({ isChangedElsewhere: false });
});

test("Ritual reads what somebody saves in Streamline", async ({ page }) => {
  await ask("POST", RECIPES, []);
  await ask("PUT", "/workflow", { context: { targetDoseWeight: 17.8, targetYield: 41, grinderSetting: "2.6" } });
  await openStreamline(page, await useSkin("streamline.js"));
  await choose(page, page.locator('button[title="Long-press for options"]').first(), "Save to recipe 1");
  await expect.poll(() => recipes.ask()).toHaveLength(1);
  expect(await recipes.ask()).toMatchObject([
    {
      ritual: undefined,
      values: { coffee: { name: "Shared coffee", roaster: "Ritual" }, dose: 17.8, targetYield: 41, grind: "2.6" },
    },
  ]);
});

test("a favorite in Ritual is brewed in Streamline, and what's changed there comes back", async ({ page }) => {
  await ask("POST", RECIPES, []);
  await ask("PUT", "/workflow", { context: { targetDoseWeight: 18, targetYield: 36, grinderSetting: "2.4" } });
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).click();
  await forgetKept();
  await page.addInitScript((key) => localStorage.setItem(key, "yes"), WELCOMED_KEY);
  const heart = page.getByRole("button", { name: "Flat White is a favorite" }).first();
  const like = async (isLiked: boolean) => {
    await tap(/^Drink:/);
    if ((await heart.getAttribute("aria-pressed")) !== String(isLiked)) await heart.click();
    await tap("Close");
  };
  const flatWhite = async () => (await recipes.ask())?.find(({ ritual }) => ritual?.drink === "flatWhite");
  await page.goto(await useSkin("ritual"));
  await tap(/^Coffee:/);
  await tap(/^Shared coffee/);
  await like(true);
  try {
    await expect
      .poll(flatWhite)
      .toMatchObject({ name: "Flat White", values: { coffee: { name: "Shared coffee" }, dose: 18, grind: "2.4" } });
    // It remembers that once the recipe is there, and leaving the page before that would lose it.
    await expect.poll(kept).toMatchObject({ shared: { had: ["flatWhite"] } });
    const rows = await ask<object[]>("GET", RECIPES);
    await ask(
      "POST",
      RECIPES,
      rows.map((row) => ({ ...row, stripSlot: 1 })),
    );

    await openStreamline(page, await useSkin("streamline.js"));
    const button = page.getByRole("button", { name: /Flat White/ });
    await button.click();
    await expect.poll(workflow).toMatchObject({ context: { targetDoseWeight: 18, targetYield: 36 } });
    await page.locator("#grind-plus").click();
    await expect.poll(async () => grindOf((await workflow()).context?.grinderSetting)).not.toBe("2.4");
    const grind = grindOf((await workflow()).context?.grinderSetting)!;
    await choose(page, button, "Save changes");
    await expect.poll(flatWhite).toMatchObject({ isChangedElsewhere: true, values: { grind } });

    await page.goto(await useSkin("ritual"));
    await tap(/^Drink:/);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^Flat White(?! is)/ })
      .first()
      .click();
    await tap("See changes");
    await tap(`Use ${grind}`);
    await expect.poll(flatWhite).toMatchObject({ isChangedElsewhere: false, values: { grind } });
    await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue(grind);
  } finally {
    await page.goto(await useSkin("ritual"));
    await like(false);
    await expect.poll(flatWhite).toBeUndefined();
  }
});

test("a recipe that was made in another app becomes how its coffee is made in a drink", async ({ page }) => {
  // As DYE2 keeps one: numbers for its own screens, and what goes to the machine.
  const recipe = {
    id: "from-another-app",
    name: "Sunday Flat White",
    beanName: "Shared coffee",
    beanRoaster: "Ritual",
    capturedAt: new Date().toISOString(),
    dashboardVariables: { dose: 19.5, drink: 41, grind: 2.7 },
  };
  await ask("POST", RECIPES, [recipe]);
  await forgetKept();
  await page.addInitScript((key) => localStorage.setItem(key, "yes"), WELCOMED_KEY);
  await page.goto(await useSkin("ritual"));
  await page.getByRole("button", { name: "See recipes" }).click();
  await page.getByRole("checkbox", { name: "Sunday Flat White" }).click();
  await page.getByRole("button", { name: "Add 1" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /^Coffee:/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Shared coffee/ })
    .first()
    .click();
  await expect(page.getByRole("textbox", { name: "Grind" })).toHaveValue("2.7");
  await expect
    .poll(workflow)
    .toMatchObject({ context: { targetDoseWeight: 19.5, targetYield: 41, grinderSetting: "2.7" } });
  expect(await ask("GET", RECIPES)).toEqual([recipe]);
});
