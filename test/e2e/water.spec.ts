// The water in the tank: when it's low, and when there isn't enough for the drink.

import { STANDARD_DRINKS } from "../../src/kitchen/drinks.ts";
import { millimeters } from "../mock/server/units.ts";
import { attach, chooseDrink, cutOff, expect, test } from "./fixtures.ts";

const measured = (mm: number, size: number) => ({ mm, size, times: 3 });

test("a drink that would end below the limit asks for water before the beans are ground", async ({
  page,
  tablet,
}, info) => {
  const { machine, store } = await tablet.open("normalShot");
  store.service.state.kept.ritual = { waterUse: { espresso: measured(2, 54), steam: measured(1, 20) } };
  await tablet.reload();
  await tablet.reachText("Next: Brew");
  machine.service.state.waterLevel = millimeters(7.2);
  await tablet.reachText("Water 7mm");
  await expect(page.getByText("Next: Brew")).toBeVisible();
  await chooseDrink(page, "Flat White");
  await expect(page.getByText("Add water. Not enough for this Flat White")).toBeVisible();
  await expect(page.getByText("Next: Brew")).toHaveCount(0);
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "not enough water");
  await page.locator("header button[aria-expanded]").tap();
  await expect(page.getByText(/Needs about 3\.\dmm, which goes below your 5mm limit\./)).toBeVisible();
  await attach(page, info, "why there isn't enough");
  await page.keyboard.press("Escape");
  machine.service.state.waterLevel = millimeters(40);
  await tablet.reachText("Next: Brew");
});

test("Block at gets to the machine, and three flushes tell what one takes", async ({ page, tablet }, info) => {
  const { machine, store } = await tablet.open("normalShot");
  await tablet.press("Settings");
  await tablet.press("Water");
  await tablet.press("More block at");
  await tablet.reachMock(() => machine.service.state.refillLevel === 6);
  const flush = page.getByRole("listitem").filter({ hasText: "Flush" });
  await expect(page.getByText("Nothing measured yet")).toBeVisible();
  await expect(flush).toHaveCount(0);
  await tablet.press("Done");
  // The level has to be still before the first one, too.
  await tablet.pass(5);
  for (let time = 0; time < 3; time++) {
    machine.service.tapGroupHead("flush");
    await tablet.pass(20);
  }
  await tablet.press("Settings");
  await tablet.press("Water");
  await expect(flush).toContainText(/about [\d.]+mm/);
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "what a flush takes");
  store.service.state.kept.ritual = {
    drinks: { lately: STANDARD_DRINKS },
    waterUse: { espresso: measured(2, 54), steam: measured(1, 20), hotWater: measured(3, 150), flush: measured(1, 3) },
  };
  await tablet.reload();
  await tablet.press("Settings");
  await tablet.press("Water");
  await expect(page.getByRole("listitem").filter({ hasText: "Flat White" })).toContainText(/^Flat Whiteabout [\d.]+mm/);
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "what everything takes");
  // The list is long, so the page scrolls, and fades out where it goes on.
  const fades = page.locator("[data-more]");
  await expect(fades).toHaveCount(1);
  const last = page.getByRole("listitem").filter({ hasText: "Ristretto" });
  await expect(last).not.toBeInViewport({ ratio: 0.99 });
  await fades.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await expect(fades).toHaveCount(0);
  await attach(page, info, "the end of the list");
});

test("with a wake-up time it says that water will be low, and closing that never puts off the sleep", async ({
  page,
  tablet,
}, info) => {
  const { machine, presence } = await tablet.open("normalShot");
  Object.assign(presence.service.state, {
    sleepsAfter: 4,
    schedules: [{ id: "early", time: "06:30", daysOfWeek: [], enabled: true }],
  });
  machine.service.state.waterLevel = millimeters(9);
  await tablet.reload();
  await tablet.reachText("Water 9mm");
  const isAwake = () => machine.service.status.state !== "sleeping";
  const notice = page.getByRole("dialog", { name: "Water will be low at next wake" });
  // A touch, so that Ritual and the mock count from the same moment.
  const before = presence.service.state.lastUse;
  await page.getByText("Water 9mm").tap();
  await page.keyboard.press("Escape");
  await tablet.reachMock(() => presence.service.state.lastUse > before);
  let passed = 0;
  const passUntil = async (isTrue: () => Promise<boolean>) => {
    while (!(await isTrue())) {
      await tablet.pass(1);
      passed++;
    }
  };
  await passUntil(() => notice.isVisible());
  // Four minutes are less than twice ten, so it's halfway.
  expect(Math.abs(passed - 120)).toBeLessThan(3);
  expect(isAwake()).toBe(true);
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "before it sleeps");
  const { lastUse } = presence.service.state;

  // Nothing at all is sent for it, so nothing can count as somebody being there.
  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url()));
  await notice.getByRole("button", { name: "OK" }).tap();
  await expect(notice).toHaveCount(0);
  await tablet.pass(1);
  expect(sent).toEqual([]);
  expect(presence.service.state.lastUse).toBe(lastUse);

  // Taking the tank out does make Decaid count again. Ritual puts the machine to sleep all the same.
  machine.service.state.waterLevel = millimeters(0);
  await tablet.pass(5);
  machine.service.state.waterLevel = millimeters(9);
  await tablet.pass(5);
  expect(presence.service.state.lastUse).toBeGreaterThan(lastUse);
  passed += 11;
  await passUntil(async () => !isAwake());
  expect(Math.abs(passed - 240)).toBeLessThan(3);

  const line = page.getByRole("main", { name: "Asleep" }).getByText("Water will be low at next wake");
  await tablet.reach(() => line.isVisible());
  await attach(page, info, "asleep");
  machine.service.stop();
  const onWaking = page.getByRole("dialog", { name: "Water is low" });
  await tablet.reach(() => onWaking.isVisible());
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "awake again");
  // Filled, it goes by itself.
  machine.service.state.waterLevel = millimeters(45);
  await tablet.reach(async () => (await onWaking.count()) === 0);
});

test("without a clock, that line is in the middle and free of the buttons", async ({ page, tablet }, info) => {
  const { machine, presence, store } = await tablet.open("normalShot");
  Object.assign(presence.service.state, {
    schedules: [{ id: "early", time: "06:30", daysOfWeek: [], enabled: true }],
  });
  store.service.state.kept.ritual = { screensaver: { shows: "black", layout: "picture" } };
  machine.service.state.waterLevel = millimeters(9);
  await tablet.reload();
  await tablet.reachText("Water 9mm");
  await page.getByRole("button", { name: "Put the machine to sleep" }).tap();
  const asleep = page.getByRole("main", { name: "Asleep" });
  const line = asleep.getByText("Water will be low at next wake");
  await tablet.reach(() => line.isVisible());
  await asleep.tap({ position: { x: 20, y: 20 } });
  const wake = page.getByRole("button", { name: "Wake the machine" });
  await tablet.reach(() => wake.isVisible());

  const icon = (await line.locator("svg").boundingBox())!;
  const words = await line.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().right;
  });
  const { width } = page.viewportSize()!;
  // It drifts by a few pixels, so that it doesn't burn in.
  expect(Math.abs((icon.x + words) / 2 - width / 2)).toBeLessThan(20);
  expect(words).toBeLessThan((await wake.boundingBox())!.x);
  await attach(page, info, "asleep without a clock");
});
