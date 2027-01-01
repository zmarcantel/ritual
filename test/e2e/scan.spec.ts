// Scanning a bag: the code on the tablet, the page on a phone, and checking what came back.

import type { Locator, Page } from "@playwright/test";
import type { Simulation } from "../mock/simulate.ts";
import { SKIN_HOST } from "./addresses.ts";
import { attach, cutOff, expect, test, type Tablet } from "./fixtures.ts";
import { helpPlaywright } from "./old-browser-help.ts";

const BAG = {
  ritual: 1,
  photo: true,
  roaster: "Harbor Coffee Co",
  name: "Gedeb",
  country: "Ethiopia",
  region: null,
  variety: ["Heirloom"],
  process: "Natural",
  roastLevel: "light",
  roastDate: null,
  weightGrams: 309,
  tastingNotes: ["Blueberry", "Jasmine"],
  fromWeb: ["process"],
};

async function open(tablet: Tablet): Promise<Simulation> {
  const decaid = await tablet.open("normalShot");
  decaid.coffees.service.add({ roaster: "Harbor", name: "Kieni" }, { weight: 250, weightRemaining: 48 });
  // Where the skin is on this network.
  decaid.info.service.state.localIp = SKIN_HOST.split(":")[0]!;
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  return decaid;
}
async function scan(page: Page, tablet: Tablet): Promise<void> {
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await tablet.press("Add a coffee");
  await tablet.press("Scan bag");
}
/** Ritual asks for news from the phone by its own clock. */
async function reachPhone(page: Page, news: Locator): Promise<void> {
  while (!(await news.isVisible())) await page.clock.runFor(100);
}
const row = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });

test("a bag comes from the phone, is checked, and becomes a coffee", async ({ page, context, tablet, isOld }, info) => {
  const decaid = await open(tablet);
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await tablet.press("Add a coffee");
  await look("01 add");
  await tablet.press("Scan bag");
  const link = await page.getByRole("img", { name: "A code for your phone's camera" }).getAttribute("data-text");
  await look("02 code");
  const places = () => Object.keys(decaid.store.service.state.kept["ritual-phone"] ?? {});
  await tablet.reachMock(() => places().length === 1);

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(link!);
  if (isOld) await helpPlaywright(phone);
  await expect(phone.getByRole("heading", { name: "Scan a bag" })).toBeVisible();
  await reachPhone(page, page.getByText("Go on with your phone."));
  await look("03 phone is there");
  // The test's network has no AI on it.
  await phone.evaluate(() => document.addEventListener("click", (event) => event.preventDefault()));
  const claude = phone.getByRole("link", { name: "Copy and open Claude" });
  expect(decodeURIComponent((await claude.getAttribute("href"))!)).toContain("Read the coffee bag in my photo");
  await claude.tap();
  await expect(phone.getByRole("alert")).toHaveCount(0);
  await attach(phone, info, "04 phone");
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await phone.getByLabel("The AI's answer").fill(`Here it is:\n${JSON.stringify(BAG)}`);
  await expect(phone.getByRole("heading", { name: "It's on your tablet" })).toBeVisible();
  await attach(phone, info, "05 phone is done");
  await phone.close();

  const check = page.getByRole("dialog", { name: "Is this right?" });
  await reachPhone(page, check);
  await expect.soft(row(page, "Process")).toHaveText("ProcessNaturalFrom the web");
  await expect.soft(row(page, "Region")).toHaveText("RegionAdd");
  await look("06 check");
  await check.getByLabel("Roasted on").fill("1969-12-20");
  await row(page, "Region").tap();
  await expect(check.getByLabel("Region")).toBeFocused();
  await page.keyboard.type("Gedeo");
  await look("07 a field");
  await row(page, "In the bag").tap();
  await check.getByLabel("In the bag").fill("a lot");
  await expect(page.getByRole("button", { name: "Save coffee" })).toBeDisabled();
  await check.getByLabel("In the bag").fill("340");
  await page.keyboard.press("Enter");
  await look("08 filled in");
  await tablet.press("Save coffee");
  const same = page.getByRole("dialog", { name: "Is it the same roaster?" });
  await expect(same.getByText("The bag says “Harbor Coffee Co”.")).toBeVisible();
  await look("09 same roaster");
  await tablet.press("Done");
  await expect(page.getByRole("heading", { name: "Gedeb" })).toBeVisible();
  await look("10 the coffee");

  const { beans, batches } = decaid.coffees.service.state;
  const bean = [...beans.values()].find(({ name }) => name === "Gedeb")!;
  expect(bean).toMatchObject({
    roaster: "Harbor",
    country: "Ethiopia",
    region: "Gedeo",
    processing: "Natural",
    variety: ["Heirloom"],
    notes: "Blueberry, Jasmine",
  });
  expect([...batches.values()].find(({ beanId }) => beanId === bean.id)).toMatchObject({
    weight: 340,
    roastLevel: "Light",
    roastDate: expect.stringContaining("1969-12-20"),
  });
  // Nothing of it stays in Decaid.
  await tablet.reachMock(() => places().length === 0);
});

test("a bag can be scanned without a phone", async ({ page, tablet }, info) => {
  await open(tablet);
  await scan(page, tablet);
  await tablet.press("Open link on tablet");
  await expect(page.getByRole("link", { name: "Copy and open Gemini" })).toBeVisible();
  await attach(page, info, "01 here");
  expect(await cutOff(page)).toEqual([]);
  await page.getByLabel("The AI's answer").fill(JSON.stringify({ ...BAG, roaster: "Harbor", name: "Kieni" }));
  await expect(page.getByRole("dialog", { name: "Is this right?" })).toBeVisible();
  await tablet.press("Save coffee");
  await expect(page.getByRole("dialog", { name: "You have it already" })).toContainText("fills in what's missing");
});

test("a key comes from the phone, and then the tablet reads a bag by itself", async ({
  page,
  context,
  tablet,
  isOld,
}, info) => {
  const KEY = "a-made-up-key-0123456789";
  const decaid = await open(tablet);
  const look = async (name: string) => {
    await attach(page, info, name);
    expect(await cutOff(page)).toEqual([]);
  };
  // The test's network has no AI on it, so this is all there is of Google.
  const asked: { readonly key: string | undefined; readonly body: string | null }[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    asked.push({ key: request.headers()["x-goog-api-key"], body: request.postData() });
    const steps = [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(BAG) }] }];
    return route.fulfill({ headers, json: request.method() === "GET" ? { models: [] } : { steps } });
  });

  await scan(page, tablet);
  await tablet.press("Set up automatic scanning");
  await look("01 which");
  await page.getByRole("button", { name: /^Google/ }).tap();
  const code = page.getByRole("img", { name: "A code for your phone's camera" });
  const link = await code.getAttribute("data-text");
  await look("02 code");
  const places = () => decaid.store.service.state.kept["ritual-phone"] ?? {};
  await tablet.reachMock(() => Object.keys(places()).length === 1);

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(link!);
  if (isOld) await helpPlaywright(phone);
  await expect(phone.getByRole("heading", { name: "Connect Google" })).toBeVisible();
  await attach(phone, info, "03 phone");
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await phone.getByLabel("The key").fill(KEY);
  await expect(phone.getByRole("heading", { name: "It's on your tablet" })).toBeVisible();
  await phone.close();
  // Anybody on the network can read this.
  expect(JSON.stringify(places())).toContain("answered");
  expect(JSON.stringify(decaid.store.service.state.kept)).not.toContain(KEY);

  await reachPhone(page, page.getByRole("dialog", { name: "Google is connected" }));
  await look("04 connected");
  expect(asked).toEqual([{ key: KEY, body: null }]);
  await tablet.reachMock(() => Object.keys(places()).length === 0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(KEY);

  // It's still there after Ritual was closed.
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  await scan(page, tablet);
  await expect(page.getByText("Take a photo of the bag, or choose one that you have.")).toBeVisible();
  await look("05 camera");
  await page.getByLabel("A photo of the bag").setInputFiles({
    name: "bag.png",
    mimeType: "image/png",
    buffer: await page.screenshot(),
  });
  const check = page.getByRole("dialog", { name: "Is this right?" });
  await expect(check).toBeVisible();
  await expect(row(page, "Process")).toHaveText("ProcessNaturalFrom the web");
  const [, sent] = asked;
  expect(sent!.key).toBe(KEY);
  expect(sent!.body).toContain('"gemini-flash-latest"');
  // A JPEG, in base64.
  expect(sent!.body).toContain('"/9j/');
  await check.getByRole("button", { name: "Cancel" }).tap();

  await tablet.press("Scan bag");
  await tablet.press("Read by Google");
  const model = (name: string) => page.getByRole("button", { name, exact: true }).last();
  await expect(model("Flash")).toHaveAttribute("aria-pressed", "true");
  await model("Pro").tap();
  await page.getByRole("dialog", { name: "Google is connected" }).getByRole("button", { name: "Close" }).tap();
  await page.getByRole("dialog", { name: "Scan bag" }).getByRole("button", { name: "Cancel" }).tap();
  await page.getByRole("dialog", { name: "Add a coffee" }).getByRole("button", { name: "Close" }).tap();

  // The same is in the settings, without a bag to scan.
  await tablet.press("Settings");
  await expect(page.getByRole("button", { name: "AI", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(model("Pro")).toHaveAttribute("aria-pressed", "true");
  await look("06 settings");
  await tablet.press("Disconnect");
  await look("07 settings without");
  await tablet.press("Set up");
  await page.getByRole("button", { name: /^Google/ }).tap();
  await tablet.press("Open link on tablet");
  await page.getByLabel("The key").fill(KEY);
  const connected = page.getByRole("dialog", { name: "Google is connected" });
  await expect(model("Flash")).toHaveAttribute("aria-pressed", "true");
  await connected.getByRole("button", { name: "Done" }).tap();
  await expect(connected).toBeHidden();
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible();
});
