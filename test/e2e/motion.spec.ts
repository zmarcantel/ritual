// What moves, from where, and for how long. What starts is written down, so no test has to look at the right moment.

import type { Page } from "@playwright/test";
import { grams } from "../mock/server/units.ts";
import { chooseDrink, expect, test } from "./fixtures.ts";

interface Move {
  readonly from: string;
  readonly fades: boolean;
  readonly milliseconds: number;
}
declare global {
  interface Window {
    moves: Move[];
  }
}

const listen = (page: Page) =>
  page.addInitScript(() => {
    window.moves = [];
    // oxlint-disable-next-line typescript/unbound-method -- It's called with its element below.
    const { animate } = Element.prototype;
    Element.prototype.animate = function (frames, options) {
      const [first] = frames as Keyframe[];
      const { duration } = options as KeyframeAnimationOptions;
      window.moves.push({
        from: String(first?.transform ?? ""),
        fades: first?.opacity === 0,
        milliseconds: Number(duration),
      });
      return animate.call(this, frames, options);
    };
  });
/** What has moved since the last time that this was asked. */
const moved = (page: Page) => page.evaluate(() => window.moves.splice(0));
const page24 = (from: string): Move => ({ from: `translateX(${from}24px)`, fades: true, milliseconds: 200 });

test.describe("when motion is welcome", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("a tab comes in from its side, and a dialog leaves nothing behind", async ({ page, tablet }) => {
    await listen(page);
    await tablet.open("normalShot");
    await tablet.reachText("Next: Brew");
    expect(await moved(page)).toEqual([]);
    const tab = (name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).tap();
    await tab("Coffee");
    await expect(page.getByText("No coffees yet")).toBeVisible();
    expect(await moved(page)).toEqual([page24("")]);
    await tab("Drinks");
    await expect(page.getByText("Next: Brew")).toBeVisible();
    expect(await moved(page)).toEqual([page24("-")]);

    const bar = page.locator("header button[aria-expanded]");
    await bar.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect((await moved(page)).map(({ from }) => from.split(" ")[0])).toEqual(["", "translateY(-24px)"]);
    await bar.tap();
    // Not even the copy that fades.
    await expect(page.locator("[role=dialog]")).toHaveCount(0);
    expect((await moved(page)).length).toBe(2);
  });

  test("steps come from where they are, and what the machine does is there at once", async ({ page, tablet }) => {
    await listen(page);
    const { machine, scale } = await tablet.open("normalShot");
    await tablet.reachText("Next: Brew");
    await chooseDrink(page, "Flat White");
    // The menu itself.
    await moved(page);
    await tablet.press("Next: Brew");
    await tablet.reachText("Start over");
    expect(await moved(page)).toEqual([page24("")]);
    machine.service.tapGroupHead("espresso");
    await tablet.reach(async () => (await tablet.weight()) > 15);
    expect(await moved(page)).toEqual([]);
    // Not by itself while the cup is there.
    await tablet.reachText("Next: Milk");
    expect(await moved(page)).toEqual([]);
    scale.service.state.load = grams(-182);
    await tablet.reachText("Empty pitcher on the scale");
    expect(await moved(page)).toEqual([page24("")]);
    await tablet.pass(1);

    machine.service.tapGroupHead("steam");
    await tablet.reachStatus("Steaming");
    const pitcher = page.getByRole("list", { name: "In the pitcher" });
    await expect(pitcher).toBeVisible();
    // Only the pitcher, to where it stays until the wand is clean.
    expect(await moved(page)).toEqual([
      { from: expect.stringMatching(/^translateX\([\d.]+px\) matrix/), fades: false, milliseconds: 300 },
    ]);
    await tablet.reachStatus("Tap Stop to purge");
    machine.service.tapGroupHead("steam");
    await tablet.reachText("Purging the wand");
    expect(await moved(page)).toEqual([]);
  });
});

test("the last shot stops being offered after two minutes, and fades", async ({ page, tablet }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  await chooseDrink(page, "Flat White");
  const offer = page.getByRole("button", { name: "Convert last shot" });
  const sentence = page.getByText("You just pulled an Espresso.");
  await tablet.pass(118);
  await expect(offer).toBeVisible();
  const leaving = page.locator("[data-leaving]");
  while ((await leaving.count()) === 0) await page.clock.runFor(100);
  // Ritual's clock stands still now, so this is how both end.
  await expect(leaving).toHaveCount(2);
  for (const each of await leaving.all()) await expect(each).toHaveCSS("opacity", "0");
  await tablet.pass(1);
  await expect(offer).toHaveCount(0);
  await expect(sentence).toHaveCount(0);
  await expect(page.getByText("Next: Brew")).toBeVisible();
});

test("what a tap brings on the screensaver fades after ten seconds", async ({ page, tablet }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Put the machine to sleep");
  const saver = page.getByRole("main", { name: "Asleep" });
  await tablet.reach(() => saver.isVisible());
  await saver.tap({ position: { x: 300, y: 100 } });
  const wake = page.getByRole("button", { name: "Wake the machine" });
  await page.clock.runFor(9_900);
  await expect(saver.locator("[data-leaving]")).toHaveCount(0);
  await page.clock.runFor(200);
  // Ritual's clock stands still now, so this is how it ends.
  await expect(saver.locator("[data-leaving]")).toHaveCSS("opacity", "0");
  await page.clock.runFor(1_000);
  await expect(wake).toHaveCount(0);
  await expect(saver).toBeVisible();
});

test("nothing moves when the tablet is set to reduce motion", async ({ page, tablet }) => {
  await listen(page);
  await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await tablet.press("Next: Brew");
  await tablet.reachText("Start over");
  await page.locator("header button[aria-expanded]").tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[role=dialog]")).toHaveCount(0);
  expect(await moved(page)).toEqual([]);
});
