// Cleaning with detergent, which runs as an espresso with a profile of its own.

import { attach, cutOff, expect, test, type Tablet } from "./fixtures.ts";

type Decaid = Awaited<ReturnType<Tablet["open"]>>;
const loaded = ({ workflow }: Decaid) => workflow.service.state.current;

const JOBS = [
  { name: "Forward Flush", title: "Cleaning/Forward flush" },
  { name: "Forward Flush ×5", title: "Cleaning/Forward Flush x5" },
  { name: "Spring Clean", title: "Cleaning/Weber Spring Clean" },
] as const;

for (const { name, title } of JOBS) {
  test(`${name}, to its end and without a scale`, async ({ page, tablet }, info) => {
    const decaid = await tablet.open("normalShot", { hasScale: false });
    const before = structuredClone(loaded(decaid));
    await page.getByRole("button", { name: "Clean", exact: true }).tap();
    await page.getByRole("button", { name: new RegExp(`^${name}\\s*Not done yet`) }).tap();
    await tablet.reachText("Next: Run");
    await attach(page, info, "detergent");
    expect(await cutOff(page)).toEqual([]);
    // Nothing is loaded until it's about to run.
    expect(loaded(decaid).profile.title).toBe(before.profile.title);
    await tablet.press("Next: Run");
    await tablet.reachMock(() => loaded(decaid).profile.title === title);
    await tablet.reach(() => page.getByText("on the group head").isVisible());
    await attach(page, info, "run");
    expect(await cutOff(page)).toEqual([]);

    decaid.machine.service.tapGroupHead("espresso");
    await tablet.reachStatus("Cleaning");
    await tablet.reach(() => page.getByText(/^9s$/).isVisible());
    await attach(page, info, "running");
    expect(await cutOff(page)).toEqual([]);
    await tablet.reachStatus("Scale unavailable");
    await tablet.reachText("Next: Water Only");
    await attach(page, info, "rinse");
    await tablet.press("Next: Water Only");
    await tablet.reach(() => page.getByText("on the group head").isVisible());
    decaid.machine.service.tapGroupHead("espresso");
    await tablet.reachStatus("Cleaning");
    await tablet.reachStatus("Scale unavailable");
    await tablet.reachMock(() => loaded(decaid).profile.title === before.profile.title);
    await tablet.reach(() => page.getByText("Your recipe is loaded again.").isVisible());
    await attach(page, info, "done");
    expect(await cutOff(page)).toEqual([]);
    expect(loaded(decaid).profile).toEqual(before.profile);
    expect(loaded(decaid).context.targetYield).toBe(before.context.targetYield);
    await tablet.press("Done");
    await expect(page.getByRole("button", { name: new RegExp(`^${name}\\s*Last done today`) })).toBeVisible();
    await attach(page, info, "jobs");
    expect(await cutOff(page)).toEqual([]);
  });
}

test("a reminder, and one that was done without Ritual", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await page.getByRole("button", { name: "Clean", exact: true }).tap();
  await page.getByRole("button", { name: /^Forward Flush ×5/ }).tap();
  await tablet.reachText("Next: Run");
  const more = page.getByRole("group", { name: "Remind me" }).getByRole("button").last();
  for (let day = 0; day < 14; day++) await more.tap();
  await expect(page.getByText("Every 14 days")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Only detergent counts" })).toBeChecked();
  await attach(page, info, "a reminder");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Mark as done");
  await expect(page.getByRole("button", { name: "Done today", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Forward Flush ×5\s*Last done today/ })).toBeVisible();
  await tablet.reachMock(() => "cleanings" in (decaid.store.service.state.kept.ritual ?? {}));
});

test("stopped early, there's no coffee until it's rinsed", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  const before = structuredClone(loaded(decaid));
  await page.getByRole("button", { name: "Clean", exact: true }).tap();
  await page.getByRole("button", { name: /^Forward Flush\s*Not/ }).tap();
  await tablet.press("Next: Run");
  await tablet.reachMock(() => loaded(decaid).profile.title === JOBS[0].title);
  await tablet.reach(() => page.getByText("on the group head").isVisible());
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reach(() => page.getByText(/^5s$/).isVisible());
  await tablet.stop();
  await tablet.reachText("Stopped early. There may still be detergent inside.");
  await attach(page, info, "stopped");
  expect(await cutOff(page)).toEqual([]);

  // On every page that would make coffee, also after Ritual was closed.
  await page.clock.runFor(1_000);
  for (const tab of ["Drinks", "Brew"]) {
    await page.getByRole("button", { name: tab, exact: true }).tap();
    await tablet.reachText("Detergent inside: rinse first");
    await expect(page.getByText(before.profile.title, { exact: true })).toBeVisible();
    await attach(page, info, `detergent on ${tab}`);
  }
  await tablet.reload();
  await tablet.reachText("Detergent inside: rinse first");
  await tablet.press("Rinse");
  await tablet.press("Next: Water Only");
  await tablet.reach(() => page.getByText("on the group head").isVisible());
  decaid.machine.service.tapGroupHead("espresso");
  await tablet.reachStatus("Cleaning");
  await tablet.reachStatus("Ready");
  await tablet.reachMock(() => loaded(decaid).profile.title === before.profile.title);
  expect(loaded(decaid).profile).toEqual(before.profile);
  await page.getByRole("button", { name: "Drinks", exact: true }).tap();
  await tablet.reachText("Next: Brew");
});

test("without detergent it's one run, and a warning that's wrong can be ignored", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  const { title } = JOBS[0];
  const before = loaded(decaid).profile.title;
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  const clean = async () => {
    await tablet.press("Next: Run");
    await tablet.reachMock(() => loaded(decaid).profile.title === title);
    await tablet.reach(() => page.getByText("on the group head").isVisible());
    decaid.machine.service.tapGroupHead("espresso");
    await tablet.reachStatus("Cleaning");
    await tablet.reachStatus("Ready");
  };
  await page.getByRole("button", { name: "Clean", exact: true }).tap();
  await page.getByRole("button", { name: /^Forward Flush\s*Not/ }).tap();
  const detergent = page.getByRole("switch", { name: "Detergent" });
  await expect(detergent).toBeChecked();
  await look("detergent");
  await detergent.tap();
  const steps = page.getByRole("button", { name: /^(Setup|Detergent|Run|Rinse|Water Only)$/ });
  await expect(steps).toHaveText(["Setup", "Run"]);
  await look("no detergent");
  await clean();
  await tablet.reachMock(() => loaded(decaid).profile.title === before);
  await tablet.press("Done");

  await page.getByRole("button", { name: /^Forward Flush\s*Last done today/ }).tap();
  await expect(detergent).toBeChecked();
  await clean();
  await tablet.reachText("Skip rinse");
  await look("skip rinse");
  await page.getByRole("button", { name: "Drinks", exact: true }).tap();
  await tablet.reachText("Detergent inside: rinse first");
  await look("ignore");
  await tablet.look("light");
  await look("ignore, light");
  await tablet.press("Ignore");
  await tablet.reachMock(() => loaded(decaid).profile.title === before);
  await tablet.reachText("Next: Brew");
});
