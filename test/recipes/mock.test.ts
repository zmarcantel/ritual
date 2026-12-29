// The recipes that skins share, against the mock, and what a real Decaid can't be made to do.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createTransport, type Transport } from "../../src/decaid/transport.ts";
import { createSharedRecipes, type RecipeToShare, type SharedRecipeId } from "../../src/station/shared-recipes.ts";
import { MockDecaid } from "../mock/server/server.ts";
import { simulate, type Simulation } from "../mock/simulate.ts";
import { fromStreamline, testRecipes } from "./cases.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
beforeEach(async () => {
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
});
afterEach(async () => {
  transport.close();
  await mock.close();
});
describe("the same as on a real Decaid", () => {
  testRecipes(() => transport);
});

const EMPTY: RecipeToShare = {
  id: "one" as SharedRecipeId,
  name: "One",
  values: {
    coffee: undefined,
    grinder: undefined,
    profile: undefined,
    dose: undefined,
    targetYield: undefined,
    grind: undefined,
    steam: undefined,
    water: undefined,
  },
  ritual: { drink: "espresso", adds: undefined, milk: undefined, style: undefined },
};

test("nothing is written over a list that can't be read", async () => {
  const kept = (decaid.store.service.state.kept["dye2.reaplugin"] = { recipes: { some: "day" } as unknown });
  const recipes = createSharedRecipes(transport);
  expect(await recipes.ask()).toBeUndefined();
  expect(await recipes.save(EMPTY)).toMatchObject({ type: "refused" });
  expect(kept.recipes).toEqual({ some: "day" });
});

test("nothing is written when Decaid doesn't say what's there, and the next one still is", async () => {
  const kept = (decaid.store.service.state.kept["dye2.reaplugin"] = { recipes: fromStreamline() as unknown });
  const recipes = createSharedRecipes(transport);
  vi.spyOn(transport, "request").mockResolvedValueOnce({ type: "unreachable" });
  expect(await recipes.save(EMPTY)).toEqual({ type: "unreachable" });
  expect(kept.recipes).toEqual(fromStreamline());
  expect(await recipes.save(EMPTY)).toEqual({ type: "done" });
  expect(kept.recipes).toHaveLength(2);
});

test("the first one ever, with nothing in it, and rows that are no recipes", async () => {
  const recipes = createSharedRecipes(transport);
  expect(await recipes.ask()).toEqual([]);
  await recipes.save(EMPTY);
  expect(await recipes.ask()).toMatchObject([{ ...EMPTY, isChangedElsewhere: false }]);
  const kept = decaid.store.service.state.kept["dye2.reaplugin"]!;
  kept.recipes = [null, "text", { name: "without an id" }, ...(kept.recipes as object[])];
  expect(await recipes.ask()).toHaveLength(1);
  await recipes.remove(EMPTY.id);
  expect(kept.recipes).toEqual([null, "text", { name: "without an id" }]);
});
