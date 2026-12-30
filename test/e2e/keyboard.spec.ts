// The tablet's keyboard takes the lower half of the window, as Decaid does it on an iPad. What's typed has to stay in sight.

import type { Locator, Page } from "@playwright/test";
import { attach, expect, test } from "./fixtures.ts";

/** How much of the window an iPad mini's keyboard leaves. */
const LEFT = 0.47;
/** On a scaled page, all of something can come out as 0.9999998. */
const WHOLE = { ratio: 0.99 };

/** Taps a field, and then the keyboard comes. */
async function type(page: Page, field: Locator): Promise<{ hide: () => Promise<void> }> {
  const { width, height } = page.viewportSize()!;
  await field.tap();
  await page.setViewportSize({ width, height: Math.round(height * LEFT) });
  await expect(page.locator("[data-typing]")).toHaveCount(1);
  return {
    async hide() {
      await page.setViewportSize({ width, height });
      await expect(page.locator("[data-typing]")).toHaveCount(0);
    },
  };
}

test("every field of a coffee is above the keyboard, and so is Save", async ({ page, tablet }, info) => {
  const { coffees } = await tablet.open("normalShot");
  coffees.service.add({ roaster: "Northside", name: "Huila" }, { weight: 250 });
  await tablet.reload();
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await page.getByRole("button", { name: /^Edit/ }).first().tap();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "More about the beans" }).tap();
  const before = await sheet.boundingBox();
  const notes = sheet.getByLabel("Notes");
  const { hide } = await type(page, notes);
  await expect(notes).toBeInViewport(WHOLE);
  await notes.fill("Plum, and a bit of cocoa");
  await attach(page, info, "01 notes");
  // From one to the next, with the keyboard still there.
  for (const name of ["Roaster", "Name", "Country", "Region", "Process", "Variety", "Notes"]) {
    const field = sheet.getByLabel(name, { exact: true });
    await field.focus();
    await expect(field).toBeInViewport(WHOLE);
  }
  await expect(sheet.getByRole("heading").first()).toBeInViewport(WHOLE);
  await expect(sheet.getByRole("button", { name: "Save", exact: true })).toBeInViewport(WHOLE);
  await hide();
  expect(await sheet.boundingBox()).toEqual(before);
  await expect(notes).toHaveValue("Plum, and a bit of cocoa");
});

test("a field at the bottom of a page moves up with it, and back down", async ({ page, tablet }, info) => {
  const { machine } = await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  await tablet.press("Next: Brew");
  machine.service.tapGroupHead("espresso");
  await tablet.reachText("Next drink");
  const notes = page.getByRole("textbox", { name: "Notes" });
  const before = await notes.boundingBox();
  const { hide } = await type(page, notes);
  await expect(notes).toBeInViewport(WHOLE);
  await attach(page, info, "01 summary");
  await hide();
  expect(await notes.boundingBox()).toEqual(before);
});

test("so is every field of the other forms, and of the tabs", async ({ page, tablet }, info) => {
  await tablet.open("normalShot");
  await tablet.reachText("Next: Brew");
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: true }).first().tap();
  const dialog = page.getByRole("dialog");
  /** Each field in turn, with a keyboard of its own. */
  async function typeInAll(name: string, where: Locator): Promise<void> {
    const fields = where.locator("input:not([type=range]), textarea");
    const count = await fields.count();
    expect(count, name).toBeGreaterThan(0);
    for (let index = 0; index < count; index++) {
      const { hide } = await type(page, fields.nth(index));
      await expect(fields.nth(index), `${name}, field ${index + 1}`).toBeInViewport(WHOLE);
      if (index === count - 1) await attach(page, info, name);
      await hide();
    }
  }
  await tap(/^Profile: /);
  await typeInAll("profiles", dialog);
  await tap("Close");
  await page.getByRole("banner").getByRole("button", { expanded: false }).tap();
  await tap("Add a grinder");
  await typeInAll("grinder", dialog);
  await tap("Close");
  await tap("Brew");
  await typeInAll("Brew", page.getByRole("main"));
  await tap("Steam");
  await tap(/^Time: /);
  await typeInAll("Steam", page.getByRole("main"));
  await page.keyboard.press("Escape");
  await tap("Hot Water");
  await typeInAll("Hot Water", page.getByRole("main"));
  await tap(/^Mug: /);
  await tap("Add a mug");
  await typeInAll("mug", dialog);
  await tap("Close");
  // The list that it was opened from.
  await tap("Close");
  await tap("Add a tea");
  await typeInAll("tea", dialog);
  await tap("Close");
  await tap("Settings");
  await tap(/^Milk and/);
  await tap("Add a milk");
  await typeInAll("milk", dialog);
  await tap("Close");
  await tap(/^Sleep/);
  await tap(/Add a wake-up time/);
  await typeInAll("wake-up time", dialog);
});
