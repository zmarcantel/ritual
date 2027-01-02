import { expect, test } from "vitest";
import type { Transport } from "../decaid/transport.ts";
import { createSharedRecipes, type RecipeToShare, type SharedRecipeId } from "./shared-recipes.ts";

test("a change that failed doesn't hold up the next", async () => {
  const asked: string[] = [];
  const request = async (route: string) => {
    asked.push(route);
    return { type: "ok", body: route.startsWith("GET") ? { recipes: [{ id: "a" }] } : undefined };
  };
  const recipes = createSharedRecipes({ request } as unknown as Transport);
  // Its profile has a step that isn't one, as in something that another app wrote.
  const broken = {
    id: "x",
    name: "x",
    values: { profile: { title: "t", steps: [null] } },
    ritual: { drink: "espresso", adds: undefined, milk: undefined, style: undefined },
  } as unknown as RecipeToShare;
  await expect(recipes.save(broken)).rejects.toThrow("null");
  asked.length = 0;
  expect(await recipes.remove("a" as SharedRecipeId)).toEqual({ type: "done" });
  expect(asked).toHaveLength(2);
});
