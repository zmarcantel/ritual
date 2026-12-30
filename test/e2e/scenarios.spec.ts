// A shot in each of the mock's scenarios, as Ritual shows it.

import type { Page } from "@playwright/test";
import { SCENARIOS, type ScenarioName } from "../mock/scenarios.ts";
import { expect, test, type Tablet } from "./fixtures.ts";

const TARGET = 36;

/** Someone taps the group head, and the shot is on its way. */
async function startShot(tablet: Tablet, scenario: ScenarioName) {
  const decaid = await tablet.open(scenario);
  await tablet.reachStatus("Ready");
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Pouring");
  return decaid;
}
async function expectToStopAtTarget(tablet: Tablet) {
  await tablet.reachStatus("Ready");
  expect(await tablet.weight()).toBeGreaterThan(TARGET * 0.8);
  expect(await tablet.weight()).toBeLessThan(TARGET * 1.2);
}

// With a Record, it doesn't compile when there's a new scenario without a test.
const TESTS: Readonly<Record<ScenarioName, (tablet: Tablet, page: Page) => Promise<void>>> = {
  async normalShot(tablet) {
    await startShot(tablet, "normalShot");
    await expectToStopAtTarget(tablet);
  },

  async channeling(tablet) {
    await startShot(tablet, "channeling");
    await expectToStopAtTarget(tablet);
  },

  // Ritual stops these two by itself, because Decaid can't see the weight any more.
  async scaleDropsOut(tablet) {
    const { scale } = await startShot(tablet, "scaleDropsOut");
    await tablet.reachStatus("Ready");
    expect(scale.service.state.load).toBeLessThan(TARGET * 0.8);
  },

  async scaleGoesQuiet(tablet) {
    const { scale } = await startShot(tablet, "scaleGoesQuiet");
    await tablet.reachStatus("Ready");
    expect(scale.service.state.load).toBeLessThan(TARGET * 0.8);
  },

  async scaleBlinks(tablet) {
    await startShot(tablet, "scaleBlinks");
    await expectToStopAtTarget(tablet);
  },

  async scaleComesBack(tablet) {
    await startShot(tablet, "scaleComesBack");
    await expectToStopAtTarget(tablet);
  },

  async tankRunsEmpty(tablet) {
    await startShot(tablet, "tankRunsEmpty");
    await tablet.reachStatus("Water tank empty");
    await tablet.reachStatus("Ready");
  },

  async machineDisconnects(tablet, page) {
    await startShot(tablet, "machineDisconnects");
    await tablet.reachStatus("Machine unavailable");
    // There's nothing to send it to.
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    await tablet.reachStatus("Ready");
  },
};

for (const [name, run] of Object.entries(TESTS)) {
  test(`${name}: ${SCENARIOS[name as ScenarioName].about}`, ({ tablet, page }) => run(tablet, page));
}

test("a machine without a group head controller is started from the screen", async ({ tablet }) => {
  await tablet.open("normalShot", { groupHeadController: false });
  await tablet.press("Next: Brew");
  await tablet.reachText("Start espresso");
  await tablet.press("Start espresso");
  await tablet.reachStatus("Pouring");
  await expectToStopAtTarget(tablet);
});

test("one with a group head controller can only be stopped from the screen", async ({ tablet, page }) => {
  await startShot(tablet, "normalShot");
  await tablet.reach(async () => (await tablet.weight()) > 3);
  await tablet.press("Stop");
  await tablet.reachText("Brew again");
  await expect(page.getByRole("button", { name: "Start espresso", exact: true })).toHaveCount(0);
  expect(await tablet.weight()).toBeLessThan(TARGET / 2);
});
