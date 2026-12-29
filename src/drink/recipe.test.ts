import { SEND_EVERY_MS } from "../station/limited.ts";
import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createFakeStation, type FakeStation } from "../../test/fake-station.ts";
import type { CommandResult } from "../station/command.ts";
import { createRecipe, type RecipeEditor } from "./recipe.ts";

let station: FakeStation;
let recipe: RecipeEditor;
let dispose: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  station = createFakeStation();
  // As Decaid does.
  station.commands.changeRecipe.mockImplementation(async ({ grind, ...others }) => {
    station.change({ machine: { recipe: { ...others, ...(grind ? { grind } : {}) } } });
    return { type: "done" };
  });
  recipe = createRoot((end) => {
    dispose = end;
    return createRecipe(station);
  });
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});
function change(...args: Parameters<RecipeEditor["change"]>) {
  recipe.change(...args);
  flush();
}
const sent = () => station.commands.changeRecipe.mock.calls.map(([body]) => body);
const wait = async (ms = SEND_EVERY_MS) => {
  await vi.advanceTimersByTimeAsync(ms);
  flush();
};

test("a change shows at once, and Decaid follows the dial", async () => {
  change({ temperature: 93.5 });
  await wait(0);
  expect(sent()).toEqual([{ temperature: 93.5 }]);
  for (const temperature of [94, 94.5, 95]) change({ temperature });
  expect(recipe.temperature).toBe(95);
  await wait();
  expect(sent()).toEqual([{ temperature: 93.5 }, { temperature: 95 }]);
  expect(recipe.temperature).toBe(95);
  // Now it's Decaid's own, so another skin can change it.
  station.change({ machine: { recipe: { temperature: 88 } } });
  expect(recipe.temperature).toBe(88);
});

test("the yield follows the dose, and comes back exactly", () => {
  change({ dose: 19 });
  expect(recipe.targetYield).toBe(38);
  // Rounding each of these by itself would lose the ratio.
  for (let dose = 190; dose >= 180; dose--) change({ dose: dose / 10 });
  expect(recipe.targetYield).toBe(36);
  change({ targetYield: 45 });
  change({ dose: 20 });
  expect(recipe.targetYield).toBe(50);
});

test("it knows what each value was, until it's back or settled", () => {
  change({ dose: 19 });
  change({ grind: "2.3" });
  expect([recipe.was("dose"), recipe.was("targetYield"), recipe.was("grind")]).toEqual([18, 36, "2.4"]);
  expect(recipe.was("temperature")).toBeUndefined();
  change({ grind: "2.4" });
  expect(recipe.was("grind")).toBeUndefined();
  recipe.reset(["dose"]);
  flush();
  expect([recipe.dose, recipe.targetYield, recipe.was("dose")]).toEqual([18, 36, undefined]);
  change({ dose: 17 });
  recipe.settle();
  flush();
  expect([recipe.dose, recipe.was("dose")]).toEqual([17, undefined]);
});

test("a change while the last one is on its way is sent after it", async () => {
  let answer!: (result: CommandResult) => void;
  station.commands.changeRecipe.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  change({ grind: "2.3" });
  await wait();
  change({ grind: "2.2" });
  await wait();
  expect(sent()).toEqual([{ grind: "2.3" }]);
  answer({ type: "done" });
  await wait();
  expect(sent()).toEqual([{ grind: "2.3" }, { grind: "2.2" }]);
  expect(recipe.grind).toBe("2.2");
});

test("one that Decaid doesn't take is undone, and says so", async () => {
  station.commands.changeRecipe.mockResolvedValueOnce({ type: "refused", reason: "no" });
  change({ dose: 20 });
  await wait();
  expect(recipe.dose).toBe(18);
  expect(recipe.problem).toBe("Decaid didn't allow it.");
  change({ dose: 19 });
  expect(recipe.problem).toBeUndefined();
});

test("only what Decaid doesn't take is undone, and not what was turned meanwhile", async () => {
  let answer!: (result: CommandResult) => void;
  station.commands.changeRecipe.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  change({ temperature: 95 });
  await wait(0);
  change({ grind: "2.2" });
  answer({ type: "refused", reason: "no" });
  await wait(0);
  expect([recipe.temperature, recipe.grind]).toEqual([93, "2.2"]);
  expect(recipe.problem).toBe("Decaid didn't allow it.");
  await wait();
  expect(sent()).toEqual([{ temperature: 95 }, { grind: "2.2" }]);
  expect(recipe.grind).toBe("2.2");
});
