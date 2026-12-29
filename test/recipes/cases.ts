// What has to be true of the recipes that skins share, whichever Decaid keeps them. The same tests run against the mock with every
// other test, and against a real Decaid with `npm run recipes`.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, test } from "vitest";
import type { Transport } from "../../src/decaid/transport.ts";
import { toSend } from "../../src/station/machine.ts";
import {
  createSharedRecipes,
  type RecipeToShare,
  type SharedRecipe,
  type SharedRecipeId,
  type SharedRecipes,
} from "../../src/station/shared-recipes.ts";

/** One as another app has it. It's only typed as far as the tests need. */
export interface Row {
  id: string;
  name: string;
  stripSlot?: number | null;
  profileSnapshot: { title: string; steps: { temperature: number }[] };
  dashboardVariables: Record<string, unknown>;
  workflow: {
    context: Record<string, unknown>;
    profile: { title: string; steps: { temperature: number }[] };
    steamSettings: Record<string, unknown>;
    hotWaterData: Record<string, unknown>;
    rinseData: Record<string, unknown>;
  };
}

/** What Streamline 0.2.54 really saved. */
export const fromStreamline = (): Row[] =>
  JSON.parse(readFileSync(join(import.meta.dirname, "streamline-0.2.54.json"), "utf8")) as Row[];

const OURS = "ritual-morning" as SharedRecipeId;
const STORE = { params: { namespace: "dye2.reaplugin" }, query: { full: "1" } } as const;

/** The list itself, as another app reads and writes it. */
export function asOtherApp(transport: Transport) {
  const read = async (): Promise<Row[]> => {
    const answer = await transport.request("GET /api/v1/store/{namespace}", STORE);
    if (answer.type !== "ok") throw new Error(`Decaid didn't give its recipes: ${answer.type}`);
    return (answer.body as { recipes?: Row[] }).recipes ?? [];
  };
  const write = async (rows: unknown) => {
    const params = { namespace: STORE.params.namespace, key: "recipes" };
    const answer = await transport.request("POST /api/v1/store/{namespace}/{key}", { params, body: rows as object });
    if (answer.type !== "ok") throw new Error(`Decaid didn't keep the recipes: ${answer.type}`);
  };
  return {
    read,
    write,
    /** Changes one of them, and leaves the rest. */
    async change(id: string, how: (row: Row) => void): Promise<void> {
      const rows = await read();
      how(rows.find((row) => row.id === id)!);
      await write(rows);
    },
    /** Tapping one there: what's kept in it goes to Decaid as it is. */
    async brew(id: string) {
      const { workflow } = (await read()).find((row) => row.id === id)!;
      const answer = await transport.request("PUT /api/v1/workflow", { body: workflow as object });
      expect(answer).toMatchObject({ type: "ok" });
      const now = await transport.request("GET /api/v1/workflow");
      if (now.type !== "ok" || !now.body) throw new Error("Decaid didn't give its workflow.");
      return now.body;
    },
  };
}

export function testRecipes(connect: () => Transport): void {
  let recipes: SharedRecipes;
  let other: ReturnType<typeof asOtherApp>;
  beforeEach(async () => {
    const transport = connect();
    recipes = createSharedRecipes(transport);
    other = asOtherApp(transport);
    await other.write(fromStreamline());
  });
  const all = async () => (await recipes.ask()) ?? expect.fail("There's no answer.");
  const get = async (id: string): Promise<SharedRecipe> => {
    const found = (await all()).find((recipe) => recipe.id === id);
    return found ?? expect.fail(`There's no recipe ${id}.`);
  };
  /** A flat white with Streamline's coffee, and numbers that are easy to round wrong. */
  async function morning(change: Partial<RecipeToShare["values"]> = {}): Promise<RecipeToShare> {
    const [{ values }] = (await all()) as [SharedRecipe];
    return {
      id: OURS,
      name: "Morning Flat White",
      values: {
        ...values,
        // As Decaid takes it back. The other apps also keep what a step doesn't have.
        profile: toSend(values.profile!),
        water: undefined,
        dose: 18.3,
        targetYield: 37.5,
        grind: "2.35",
        steam: { temperature: 160, flow: 0.75, seconds: 31 },
        ...change,
      },
      ritual: { drink: "flatWhite", adds: "milk", milk: { id: "whole", grams: 130 }, style: undefined },
    };
  }

  test("one that Streamline saved can be read", async () => {
    const [recipe] = await all();
    expect(recipe).toMatchObject({
      name: "Simple Trial Huila",
      ritual: undefined,
      isChangedElsewhere: false,
      values: {
        coffee: { name: "Trial Huila", roaster: "Northside" },
        grinder: undefined,
        dose: 18.2,
        targetYield: 40,
        grind: "2.4",
        steam: { temperature: 160, flow: 0.8, seconds: 33 },
        water: { temperature: 75, flow: 10, volume: 50 },
      },
    });
    expect(recipe?.values.profile?.steps.map(({ temperature }) => temperature)).toEqual([90, 90]);
  });

  test("one that Ritual saves is the same when it's read, and the others stay as they are", async () => {
    const recipe = await morning();
    expect(await recipes.save(recipe)).toEqual({ type: "done" });
    expect(await get(OURS)).toMatchObject({ ...recipe, isChangedElsewhere: false });
    expect((await other.read())[0]).toEqual(fromStreamline()[0]);
  });

  test("nothing drifts when it's read and saved again and again", async () => {
    await recipes.save(await morning());
    const plain = async () => (await other.read()).map((row) => ({ ...row, capturedAt: "" }));
    const first = await plain();
    for (let round = 0; round < 5; round++) {
      const { ritual, ...rest } = await get(OURS);
      await recipes.save({ ...rest, ritual: ritual! });
    }
    expect(await plain()).toEqual(first);
  });

  test("another app that brews it gives the machine the same values", async () => {
    await recipes.save(await morning());
    const now = await other.brew(OURS);
    expect(now.context).toMatchObject({ targetDoseWeight: 18.3, targetYield: 37.5, grinderSetting: "2.35" });
    expect(now.context).toMatchObject({ coffeeName: "Trial Huila", coffeeRoaster: "Northside" });
    expect(now.steamSettings).toMatchObject({ targetTemperature: 160, duration: 31, flow: 0.75 });
    expect(now.profile).toMatchObject({ title: "Simple", steps: [{ temperature: 90 }, { temperature: 90 }] });
  });

  test("an espresso doesn't change the other app's steam and water", async () => {
    const recipe = await morning();
    await recipes.save({
      ...recipe,
      ritual: { ...recipe.ritual, drink: "espresso", adds: undefined, milk: undefined },
    });
    const row = (await other.read()).find(({ id }) => id === OURS)!;
    expect(row.workflow.steamSettings).toBeUndefined();
    expect(row.workflow.hotWaterData).toBeUndefined();
    // Nor does somebody who steams more after it change the espresso.
    await other.change(OURS, ({ workflow, dashboardVariables }) => {
      workflow.steamSettings = { targetTemperature: 160, duration: 50, flow: 1 };
      dashboardVariables.steamTimeS = 50;
    });
    expect((await get(OURS)).isChangedElsewhere).toBe(false);
  });

  test("a change in another app is noticed, and what only Ritual knows is still there", async () => {
    const recipe = await morning();
    await recipes.save(recipe);
    await other.change(OURS, ({ workflow, dashboardVariables }) => {
      dashboardVariables.grind = 2.7;
      workflow.context.grinderSetting = "2.7";
    });
    const changed = await get(OURS);
    expect(changed).toMatchObject({ isChangedElsewhere: true, ritual: recipe.ritual, values: { grind: "2.7" } });
    // Then both apps have the same again, whichever side it was.
    await recipes.save({ ...recipe, values: changed.values });
    expect(await get(OURS)).toMatchObject({ isChangedElsewhere: false, values: { grind: "2.7" } });
    await recipes.save(recipe);
    expect(await get(OURS)).toMatchObject({ isChangedElsewhere: false, values: { grind: "2.35" } });
  });

  test("another name, place, bag, or way of writing a number is no change", async () => {
    await recipes.save(await morning({ grind: "2.5" }));
    await other.change(OURS, (row) => {
      Object.assign(row, { name: "Mornings", title: "Mornings", stripSlot: 3 });
      Object.assign(row.workflow.context, { beanBatchId: "a-new-bag", grinderSetting: "2.50", targetYield: 37.5001 });
      row.workflow.profile.steps.forEach((step) => (step.temperature += 0.0001));
    });
    expect(await get(OURS)).toMatchObject({ name: "Mornings", isChangedElsewhere: false });
  });

  test("a copy that somebody made of it isn't Ritual's", async () => {
    await recipes.save(await morning());
    const rows = await other.read();
    await other.write([...rows, { ...rows.at(-1)!, id: "a-copy" }]);
    expect((await get("a-copy")).ritual).toBeUndefined();
    expect((await get(OURS)).ritual).toBeDefined();
  });

  test("what only the other apps know stays, also in one of theirs that becomes Ritual's too", async () => {
    const [theirs] = fromStreamline() as [Row];
    const { id, name, values } = await get(theirs.id);
    const ritual = { drink: "latte", adds: "milk", milk: { id: "oat", grams: 180 }, style: undefined } as const;
    await recipes.save({ id, name, values, ritual });
    const [row] = await other.read();
    expect(row).toMatchObject({ stripSlot: theirs.stripSlot, workflow: { rinseData: theirs.workflow.rinseData } });
    expect(row?.dashboardVariables).toMatchObject(theirs.dashboardVariables);
    expect((await all()).map((recipe) => recipe.ritual)).toEqual([ritual]);
  });

  test.for([
    ["2+3 clicks", null],
    ["0", 0],
    [undefined, null],
  ] as const)("a grind of %s comes back as it is", async ([grind, number]) => {
    await recipes.save(await morning({ grind }));
    expect((await get(OURS)).values.grind).toBe(grind);
    expect((await other.read()).at(-1)?.dashboardVariables.grind).toBe(number);
  });

  test("it doesn't take a place on the other app's screen, nor the others' places", async () => {
    await recipes.save(await morning());
    expect((await other.read()).map(({ stripSlot }) => stripSlot)).toEqual([1, null]);
    // From before there were places. Then the first one counts for all of them.
    const [{ stripSlot: _, ...old }] = fromStreamline() as [Row];
    await other.write([old]);
    await recipes.save(await morning());
    expect((await other.read()).some((row) => "stripSlot" in row)).toBe(false);
  });

  test("two that are saved at once are both there, and one can be removed", async () => {
    const recipe = await morning();
    await Promise.all([recipes.save(recipe), recipes.save({ ...recipe, id: "ritual-evening" as SharedRecipeId })]);
    expect((await all()).map(({ id }) => id)).toEqual([fromStreamline()[0]!.id, OURS, "ritual-evening"]);
    await recipes.remove(OURS);
    expect((await all()).map(({ id }) => id)).toEqual([fromStreamline()[0]!.id, "ritual-evening"]);
  });
}
