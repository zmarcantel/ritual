// Ritual, installed in a real Decaid. The readings are Decaid's own, so this is what tells us that our mock is right.

import { expect, test, type Page } from "@playwright/test";
import { ask, connectSimulatedDevices, hear, shotIds } from "./decaid.ts";
import type { ShotStateEvent } from "../../.decaid/websocket-schemas.ts";

const TARGET = 36;
const isSettled = () => hear<ShotStateEvent>("ws/v1/machine/shotState", ({ state }) => state === "idle");
const status = (page: Page) => page.getByRole("status");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
async function weightOn(page: Page): Promise<number> {
  return Number.parseFloat(await page.getByLabel("Scale").getByRole("definition").first().innerText());
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await ask("PUT", "/machine/state/idle");
  // Each time, because Decaid disconnects the scale when the machine goes to sleep.
  await connectSimulatedDevices();
  await isSettled();
  await ask("POST", "/settings", { gatewayMode: "tracking" });
  await ask("PUT", "/workflow", { context: { targetYield: TARGET } });
});
test.afterEach(() => expect(errors).toEqual([]));

test("asks for tracking mode, and switches to it", async ({ page }) => {
  await ask("POST", "/settings", { gatewayMode: "disabled" });
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Switch to tracking");
  await expect(status(page)).toHaveText("Ready");
  expect(await ask("GET", "/settings")).toMatchObject({ gatewayMode: "tracking" });
});

test("a shot is followed, stops at its weight, and is saved", async ({ page }) => {
  const before = await shotIds();
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Start espresso");
  await expect(status(page)).toHaveText("Espresso: pouring");
  await expect.poll(() => weightOn(page)).toBeGreaterThan(5);
  await expect(status(page)).toHaveText("Ready");
  await isSettled();
  expect(await weightOn(page)).toBeGreaterThan(TARGET / 2);
  expect(await weightOn(page)).toBeLessThan(TARGET * 1.25);
  expect(await shotIds()).toHaveLength(before.length + 1);
});

test("a shot can be stopped, and the scale tared", async ({ page }) => {
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Start espresso");
  // Until then, the scale has the weight of the shot before.
  await expect(status(page)).toHaveText("Espresso: pouring");
  await expect.poll(() => weightOn(page)).toBeGreaterThan(3);
  await press(page, "Stop");
  await expect(status(page)).toHaveText("Ready");
  await isSettled();
  expect(await weightOn(page)).toBeLessThan(TARGET * 0.75);
  await press(page, "Tare");
  await expect(page.getByRole("button", { name: "Tare" })).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await weightOn(page)).toBeLessThan(1);
});

test("the machine sleeps and wakes up, and the scale with it", async ({ page }) => {
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Sleep");
  await expect(status(page)).toHaveText("Asleep");
  await expect(page.getByText("No scale.")).toBeVisible();
  await press(page, "Wake");
  await expect(status(page)).toHaveText("Ready");
  // A sensor has a weight too, but writes it in lower case.
  await expect(page.getByText("Weight", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a scale that's gone is brought back", async ({ page }) => {
  await page.goto(process.env.SKIN_URL!);
  await expect(status(page)).toHaveText("Ready");
  await ask("PUT", "/devices/disconnect", { deviceId: "MockScale" });
  await page.getByRole("button", { expanded: false }).click();
  const panel = page.getByRole("dialog", { name: "Machine and devices" });
  await press(page, "Reconnect");
  await expect(panel.getByRole("button", { name: /Reconnect|Looking/ })).toHaveCount(0);
  await expect(panel).not.toContainText("Unavailable");
  await expect(panel).toContainText("Serial number");
  await expect(panel).toContainText(/Decaid \d/);
});

// Not something we want, but something that Ritual has to allow for (R0004B). When this fails, Decaid has fixed it.
test("Decaid misses a shot that starts while the last one is settling", async ({ page }) => {
  const before = await shotIds();
  await page.goto(process.env.SKIN_URL!);
  await press(page, "Start espresso");
  await hear<ShotStateEvent>("ws/v1/machine/shotState", ({ state }) => state === "stopping");
  await expect(status(page)).toHaveText("Ready");
  await press(page, "Start espresso");
  // The first one is done, and the machine is already making the second.
  const done = await hear<ShotStateEvent>("ws/v1/machine/shotState", ({ state }) => state === "idle");
  expect(done).toMatchObject({ shotId: null, machineState: "espresso" });
  await expect.poll(() => weightOn(page)).toBeGreaterThan(TARGET * 2);
  await expect(status(page)).toHaveText("Espresso: pouring");
  await press(page, "Stop");
  await expect(status(page)).toHaveText("Ready");
  expect(await shotIds()).toHaveLength(before.length + 1);
});
