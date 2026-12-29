// The recipes that skins share, on a real Decaid, and with DYE2's own code.

import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTransport } from "../../src/decaid/transport.ts";
import { createSharedRecipes, type SharedRecipeId } from "../../src/station/shared-recipes.ts";
import { ask, fetchAsApp, HOST } from "../real/decaid.ts";
import { asOtherApp, fromStreamline, testRecipes } from "./cases.ts";
import { DYE2, plugin } from "./dye2.ts";

const transport = createTransport({ http: `http://${HOST}`, ws: `ws://${HOST}` });
let version: string;
beforeAll(async () => {
  // Node's own says that it's from a browser, and Decaid refuses a browser that's on another site.
  vi.stubGlobal("fetch", fetchAsApp);
  ({ version } = await plugin());
});
afterAll(() => transport.close());

testRecipes(() => transport);

const recipes = createSharedRecipes(transport);
const other = asOtherApp(transport);

test("Ritual reads what DYE2 saves of the machine", async () => {
  await other.brew(fromStreamline()[0]!.id);
  const context = { targetDoseWeight: 17.8, targetYield: 41.5, grinderSetting: "12.75" };
  await ask("PUT", "/workflow", { context, steamSettings: { targetTemperature: 155, duration: 27, flow: 0.9 } });
  await ask("POST", `/plugins/${DYE2}/save-recipe`, { name: "From DYE2" });
  const saved = (await recipes.ask())?.find(({ name }) => name === "From DYE2");
  expect(saved).toMatchObject({
    ritual: undefined,
    values: {
      coffee: { name: "Trial Huila", roaster: "Northside" },
      dose: 17.8,
      targetYield: 41.5,
      grind: "12.75",
      steam: { temperature: 155, seconds: 27, flow: 0.9 },
      profile: { title: "Simple" },
    },
  });
});

test("DYE2 leaves Ritual's recipes as they are when it starts, and when it saves another", async () => {
  const [{ values }] = (await recipes.ask()) as [NonNullable<Awaited<ReturnType<typeof recipes.ask>>>[number]];
  const ritual = { drink: "latte", adds: "milk", milk: { id: "oat", grams: 180 }, style: "extra-hot" } as const;
  await recipes.save({ id: "ritual-latte" as SharedRecipeId, name: "Latte", values, ritual });
  const ours = async () => (await other.read()).find(({ id }) => id === "ritual-latte");
  const before = await ours();
  // It puts old recipes right when it starts.
  await ask("POST", `/plugins/${DYE2}/disable`);
  await ask("POST", `/plugins/${DYE2}/enable`);
  await ask("POST", `/plugins/${DYE2}/save-recipe`, { name: "Another" });
  expect(await ours()).toEqual(before);
});

test("the recipes are there without DYE2", async () => {
  await ask("POST", `/plugins/${DYE2}/disable`);
  try {
    expect(await recipes.ask()).toMatchObject([{ name: "Simple Trial Huila" }]);
  } finally {
    await ask("POST", `/plugins/${DYE2}/enable`);
  }
});

test("it was the same DYE2 all along", async () => {
  expect((await plugin()).version).toBe(version);
});
