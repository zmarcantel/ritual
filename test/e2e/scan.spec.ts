// Scanning a bag: the code on the tablet, the page on a phone, and checking what came back.

import type { Locator, Page } from "@playwright/test";
import { readLook } from "../../src/station/bag-look.ts";
import { LOOKS } from "../bag-looks.ts";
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

/** Connects Google, on this tablet. What it answers about the first photo is no bag. */
async function connect(page: Page, tablet: Tablet): Promise<{ readonly photos: string[] }> {
  const photos: string[] = [];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    if (request.method() === "GET") return route.fulfill({ headers, json: { models: [] } });
    photos.push(request.postData() ?? "");
    const text = photos.length === 1 ? "I see a kitchen." : JSON.stringify(BAG);
    return route.fulfill({
      headers,
      json: { steps: [{ type: "model_output", content: [{ type: "text", text }] }] },
    });
  });
  await scan(page, tablet);
  await tablet.press("Set up automatic scanning");
  await page.getByRole("button", { name: /^Google/ }).tap();
  await tablet.press("Open link on tablet");
  await page.getByLabel("The key").fill("a-made-up-key-0123456789");
  await expect(page.getByRole("dialog", { name: "Google is connected" })).toBeVisible();
  return { photos };
}
/** A drawn picture takes the camera's place: tests have no camera, and no HTTPS. */
async function giveCamera(page: Page, hasOnlyPlayer: boolean): Promise<void> {
  await page.evaluate((only) => {
    const drawn = document.createElement("canvas");
    [drawn.width, drawn.height] = [1_600, 1_200];
    const context = drawn.getContext("2d")!;
    const draw = () => {
      context.fillStyle = "#7a4b2a";
      context.fillRect(0, 0, 1_600, 1_200);
      context.fillStyle = "#fff";
      context.font = "160px sans-serif";
      context.fillText("Gedeb", 300, 600);
    };
    draw();
    // The page's own clock stands still in a test, and a camera doesn't.
    const ticks = "setInterval(() => postMessage(0), 30)";
    new Worker(URL.createObjectURL(new Blob([ticks], { type: "text/javascript" }))).onmessage = draw;
    const getUserMedia = async () => drawn.captureStream(30);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    if (!only) return;
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query.includes("video-playable-inline") ? ({ matches: true } as MediaQueryList) : match(query);
  }, hasOnlyPlayer);
}

for (const hasOnlyPlayer of [false, true])
  test(`a tap anywhere takes the photo${hasOnlyPlayer ? ", where videos only play in the system's player" : ""}`, async ({
    page,
    tablet,
    browserName,
  }, info) => {
    const decaid = await open(tablet);
    const brightness = () => decaid.display.service.state.brightness;
    const { photos } = await connect(page, tablet);
    await giveCamera(page, hasOnlyPlayer);
    await page.getByRole("dialog", { name: "Google is connected" }).getByRole("button", { name: "Scan bag" }).tap();
    if (hasOnlyPlayer && !(browserName === "webkit" && process.platform === "darwin")) {
      // Only Safari's engine has such a player, and only on Apple's systems does it give a worker the pictures. Anywhere else, it's
      // the system's camera.
      await expect(page.getByText("Hold the bag up to the tablet's camera.")).toBeVisible();
      return;
    }
    const view = page.getByRole("dialog", { name: "Scan bag" });
    await expect(view.getByText("Tap anywhere to take the photo")).toBeVisible();
    // The screen lights the bag.
    await tablet.reachMock(() => brightness() === 99);
    await attach(page, info, "30 camera");
    expect(await cutOff(page)).toEqual([]);
    const { width, height } = page.viewportSize()!;
    await page.touchscreen.tap(width * 0.3, height * 0.7);
    await expect(view.getByRole("alert")).toContainText("No bag could be read in that photo.");
    await attach(page, info, "31 no bag");
    await page.touchscreen.tap(width * 0.7, height * 0.4);
    await expect(page.getByRole("dialog", { name: "Is this right?" })).toBeVisible();
    await tablet.reachMock(() => brightness() === 100);
    expect(photos).toHaveLength(2);
    for (const photo of photos) expect(photo).toContain('"/9j/');
  });

test("the ring light is set and tried in the settings", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  await connect(page, tablet);
  await giveCamera(page, false);
  await page.getByRole("dialog", { name: "Google is connected" }).getByRole("button", { name: "Close" }).tap();
  await page
    .getByRole("dialog", { name: "Scan bag" })
    .getByRole("button", { name: /^Close/ })
    .tap();
  await page.getByRole("dialog", { name: "Add a coffee" }).getByRole("button", { name: "Close" }).tap();
  await tablet.press("Settings");
  await page.getByRole("button", { name: "AI", exact: true }).tap();
  await tablet.press("More ring light");
  await tablet.press("Less brightness");
  await expect(page.getByRole("group", { name: "Ring light" })).toContainText("15%");
  await expect(page.getByRole("group", { name: "Brightness" })).toContainText("90%");
  await attach(page, info, "40 settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Try it");
  const view = page.getByRole("dialog", { name: "Ring light" });
  await expect(view.getByText("Tap anywhere to close")).toBeVisible();
  await tablet.reachMock(() => decaid.display.service.state.brightness === 90);
  await attach(page, info, "41 trying");
  await page.touchscreen.tap(page.viewportSize()!.width * 0.3, page.viewportSize()!.height * 0.7);
  await expect(view).toBeHidden();
  await tablet.reachMock(() => decaid.display.service.state.brightness === 100);
  for (const _ of [15, 10, 5]) await tablet.press("Less ring light");
  await expect(page.getByRole("group", { name: "Ring light" })).toContainText("Off");
  await expect(page.getByRole("group", { name: "Brightness" })).toBeHidden();
});

const pictures = (page: Page) => page.locator("svg:has(clipPath)");

test("without a key, the picture of a bag comes with the same answer", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  await scan(page, tablet);
  const code = page.getByRole("img", { name: "A code for your phone's camera" });
  const isWanted = page.getByRole("switch", { name: "Bag picture" });
  await expect(isWanted).not.toBeChecked();
  await expect(code).not.toHaveAttribute("data-text", /look/);
  await isWanted.tap();
  await expect(isWanted).toBeChecked();
  await expect(code).toHaveAttribute("data-text", /\.look$/);
  await attach(page, info, "50 wanted");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Open link on tablet");
  const claude = page.getByRole("link", { name: "Copy and open Claude" });
  expect(decodeURIComponent((await claude.getAttribute("href"))!)).toContain('"look"');
  await expect(isWanted).toBeChecked();
  await attach(page, info, "51 here");
  expect(await cutOff(page)).toEqual([]);
  await page.getByLabel("The AI's answer").fill(JSON.stringify({ ...BAG, roaster: "Harbor", look: LOOKS.sticker }));
  await tablet.press("Save coffee");
  await expect(page.getByRole("heading", { name: "Gedeb" })).toBeVisible();
  // In the list and on its page. The other coffee has an empty space.
  await expect(pictures(page)).toHaveCount(2);
  await expect(pictures(page).first()).toContainText("GEDEB");
  await attach(page, info, "52 the coffee");
  expect(await cutOff(page)).toEqual([]);
  const bean = [...decaid.coffees.service.state.beans.values()].find(({ name }) => name === "Gedeb")!;
  expect(bean.extras).toMatchObject({ ritual: { look: JSON.parse(JSON.stringify(readLook(LOOKS.sticker))) } });

  // Off shows none, and the coffee keeps it.
  await tablet.press("Settings");
  await page.getByRole("button", { name: "Display", exact: true }).tap();
  const isShown = page.getByRole("switch", { name: "Bag pictures" });
  await expect(isShown).toBeChecked();
  await attach(page, info, "53 settings");
  expect(await cutOff(page)).toEqual([]);
  await isShown.tap();
  await tablet.press("Done");
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await expect(page.getByRole("heading", { name: /Gedeb|Kieni/ })).toBeVisible();
  await expect(pictures(page)).toHaveCount(0);
  expect(decaid.coffees.service.state.beans.get(bean.id)!.extras).toEqual(bean.extras);
});

/** An AI that answers about the bag at once, and about its picture when it's told to. */
async function askTwice(page: Page, tablet: Tablet) {
  let answer: (text: string) => void = () => {};
  const answered = new Promise<string>((resolve) => (answer = resolve));
  const asked: string[] = [];
  await connect(page, tablet);
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://generativelanguage.googleapis.com/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    asked.push(request.postData()!);
    const text = asked.length === 1 ? JSON.stringify({ ...BAG, roaster: "Harbor" }) : await answered;
    const json = { steps: [{ type: "model_output", content: [{ type: "text", text }] }] };
    // Nobody is there to hear it, if Ritual gave up.
    return route.fulfill({ headers, json }).catch(() => {});
  });
  await page.getByRole("dialog", { name: "Google is connected" }).getByRole("button", { name: "Scan bag" }).tap();
  const photo = async () =>
    page.getByLabel("A photo of the bag").setInputFiles({
      name: "bag.png",
      mimeType: "image/png",
      buffer: await page.screenshot(),
    });
  return { asked, answer, photo };
}

test("with a key, the picture comes later, and nobody waits for it", async ({ page, tablet }, info) => {
  const decaid = await open(tablet);
  const { asked, answer, photo } = await askTwice(page, tablet);
  await page.getByRole("switch", { name: "Bag picture" }).tap();
  await attach(page, info, "54 photo");
  expect(await cutOff(page)).toEqual([]);
  const second = page.waitForRequest((request) => request.postData()?.includes("Describe its front") ?? false);
  await photo();
  await expect(page.getByRole("dialog", { name: "Is this right?" })).toBeVisible();
  await tablet.press("Save coffee");
  await expect(page.getByRole("heading", { name: "Gedeb" })).toBeVisible();
  await second;
  expect(asked).toHaveLength(2);
  expect(asked[0]).toContain("google_search");
  expect(asked[1]).not.toContain("google_search");
  expect(asked[1]).toContain("Describe its front");
  expect(asked[1]).toContain("Harbor");
  await expect(pictures(page)).toHaveCount(0);
  answer(JSON.stringify(LOOKS.sideways));
  const look = () => [...decaid.coffees.service.state.beans.values()].find(({ name }) => name === "Gedeb")!.extras;
  await tablet.reachMock(() => look() != null);
  await expect(pictures(page)).toHaveCount(2);
  await attach(page, info, "55 it came");
  expect(await cutOff(page)).toEqual([]);
  // And in the drink.
  await tablet.press("Go to Drinks");
  await expect(pictures(page)).toHaveCount(1);
  await attach(page, info, "56 setup");
  expect(await cutOff(page)).toEqual([]);
  await page.getByRole("button", { name: /^Coffee:/ }).tap();
  await expect(page.getByRole("dialog").locator("svg:has(clipPath)")).toHaveCount(1);
  await attach(page, info, "57 choose");
  expect(await cutOff(page)).toEqual([]);
});

test("with a key, a bag that isn't saved leaves nothing, and without the switch there's one request", async ({
  page,
  tablet,
}) => {
  const decaid = await open(tablet);
  const { asked, photo } = await askTwice(page, tablet);
  const check = page.getByRole("dialog", { name: "Is this right?" });
  await photo();
  await expect(check).toBeVisible();
  expect(asked).toHaveLength(1);
  await check.getByRole("button", { name: "Cancel" }).tap();
  await tablet.press("Scan bag");
  await page.getByRole("switch", { name: "Bag picture" }).tap();
  asked.length = 0;
  const second = page.waitForRequest((request) => request.postData()?.includes("Describe its front") ?? false);
  await photo();
  const request = await second;
  await expect(check).toBeVisible();
  const stopped = page.waitForEvent("requestfailed", (failed) => failed === request);
  await check.getByRole("button", { name: "Cancel" }).tap();
  await stopped;
  expect([...decaid.coffees.service.state.beans.values()].map(({ name }) => name)).toEqual(["Kieni"]);
});

/** A coffee that's there, with pictures on. */
async function openWithPictures(page: Page, tablet: Tablet, look?: unknown) {
  const decaid = await open(tablet);
  decaid.store.service.state.kept.ritual = { preferences: { bagPictures: true } };
  const bean = [...decaid.coffees.service.state.beans.values()][0]!;
  if (look) bean.extras = { ritual: { version: 1, look }, another: { skin: "s" } };
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  const extras = () => decaid.coffees.service.state.beans.get(bean.id)!.extras;
  return { decaid, extras };
}
const sheet = (page: Page) => page.getByRole("dialog", { name: "Bag picture" });
const choice = (page: Page, group: string, name: string) =>
  sheet(page).getByRole("group", { name: group, exact: true }).getByRole("button", { name, exact: true });
const choose = (page: Page, group: string, name: string) => choice(page, group, name).tap();
const editKieni = (page: Page) =>
  page.getByRole("region", { name: "Kieni" }).locator("header").getByRole("button", { name: "Edit" }).tap();

test("a picture is changed by hand from the coffee's page", async ({ page, tablet }, info) => {
  const { extras } = await openWithPictures(page, tablet, LOOKS.sideways);
  await attach(page, info, "60 page");
  await tablet.press("Change picture");
  await expect(choice(page, "Color", "Pink")).toHaveAttribute("aria-pressed", "true");
  await attach(page, info, "61 editor");
  expect(await cutOff(page)).toEqual([]);
  await choose(page, "Shape", "Tin");
  await choose(page, "Color", "Green");
  await choose(page, "Label", "Round");
  await choose(page, "Label color", "Yellow");
  await sheet(page).getByRole("switch", { name: "Illustration" }).tap();
  await attach(page, info, "62 changed");
  // Leaving is not saving.
  await sheet(page).getByRole("button", { name: "Cancel" }).tap();
  await expect(sheet(page)).toBeHidden();
  expect(extras()).toMatchObject({ ritual: { look: { shape: "bag" } } });
  await tablet.press("Change picture");
  await choose(page, "Shape", "Tin");
  await choose(page, "Label", "No");
  await expect(sheet(page).getByRole("group", { name: "Label color" })).toBeHidden();
  await sheet(page).getByRole("button", { name: "Save" }).tap();
  await expect(sheet(page)).toBeHidden();
  const look = { ...readLook(LOOKS.sideways)!, shape: "tin", label: undefined };
  await tablet.reachMock(() => JSON.stringify(extras()).includes("tin"));
  expect(extras()).toMatchObject({ another: { skin: "s" }, ritual: { look: { shape: look.shape, art: look.art } } });
  expect(JSON.stringify(extras())).not.toContain('"arch"');
});

test("a picture is added in Edit from another photo, and what was typed there stays", async ({
  page,
  tablet,
}, info) => {
  const { extras } = await openWithPictures(page, tablet);
  await expect(page.getByRole("button", { name: "Add picture" })).toBeVisible();
  await attach(page, info, "63 add");
  expect(await cutOff(page)).toEqual([]);
  await editKieni(page);
  const edit = page.getByRole("dialog", { name: "Edit Kieni" });
  await edit.getByLabel("Name").fill("Kieni AA");
  await edit.getByRole("button", { name: "Bag picture" }).tap();
  await attach(page, info, "64 plain");
  expect(await cutOff(page)).toEqual([]);
  await sheet(page).getByRole("button", { name: "New photo" }).tap();
  const code = page.getByRole("img", { name: "A code for your phone's camera" });
  await expect(code).toHaveAttribute("data-text", /\.picture$/);
  await attach(page, info, "65 code");
  expect(await cutOff(page)).toEqual([]);
  await sheet(page).getByRole("button", { name: "Cancel" }).tap();
  await sheet(page).getByRole("button", { name: "New photo" }).tap();
  await tablet.press("Open link on tablet");
  await attach(page, info, "66 here");
  expect(await cutOff(page)).toEqual([]);
  await page.getByLabel("The AI's answer").fill(JSON.stringify(LOOKS.sticker));
  await expect(choice(page, "Color", "Light blue")).toHaveAttribute("aria-pressed", "true");
  // Only a look so far.
  expect(extras() ?? null).toBeNull();
  await sheet(page).getByRole("button", { name: "Save" }).tap();
  await expect(sheet(page)).toBeHidden();
  await expect(edit.getByLabel("Name")).toHaveValue("Kieni AA");
  await expect(edit.locator("svg:has(clipPath)")).toHaveCount(1);
  await attach(page, info, "67 edit");
  expect(await cutOff(page)).toEqual([]);
  await edit.getByRole("button", { name: "Cancel" }).tap();
  // The picture had its own Save.
  expect(extras()).toMatchObject({ ritual: { look: JSON.parse(JSON.stringify(readLook(LOOKS.sticker))) } });
  await expect(page.getByRole("heading", { name: "Kieni", exact: true })).toBeVisible();
});

test("with a key, a new photo asks only for the picture", async ({ page, tablet }, info) => {
  const { extras } = await openWithPictures(page, tablet, LOOKS.sideways);
  await connect(page, tablet);
  const close = (name: string) =>
    page
      .getByRole("dialog", { name })
      .getByRole("button", { name: /^Close/ })
      .tap();
  for (const name of ["Google is connected", "Scan bag", "Add a coffee"]) await close(name);
  const asked: string[] = [];
  const answers = ["I can't see a bag.", JSON.stringify(LOOKS.script)];
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://generativelanguage.googleapis.com/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    asked.push(request.postData()!);
    const json = { steps: [{ type: "model_output", content: [{ type: "text", text: answers.shift() }] }] };
    return route.fulfill({ headers, json });
  });
  await tablet.press("Change picture");
  await sheet(page).getByRole("button", { name: "New photo" }).tap();
  const photo = async () =>
    page
      .getByLabel("A photo of the bag")
      .setInputFiles({ name: "bag.png", mimeType: "image/png", buffer: await page.screenshot() });
  await photo();
  await expect(sheet(page).getByRole("alert")).toContainText("No bag could be seen in that photo.");
  await attach(page, info, "68 no bag");
  expect(await cutOff(page)).toEqual([]);
  await sheet(page).getByRole("button", { name: "Google" }).tap();
  await page.getByRole("dialog", { name: "Google is connected" }).getByRole("button", { name: "Take a photo" }).tap();
  await photo();
  await expect(sheet(page).getByRole("button", { name: "Save" })).toBeVisible();
  await attach(page, info, "69 its picture");
  expect(asked).toHaveLength(2);
  for (const each of asked) expect(each).toContain("Describe its front");
  await sheet(page).getByRole("button", { name: "Save" }).tap();
  await expect(sheet(page)).toBeHidden();
  expect(extras()).toMatchObject({ ritual: { look: JSON.parse(JSON.stringify(readLook(LOOKS.script))) } });
});

test("with a key, the picture can come from a photo on the web", async ({ page, tablet }, info) => {
  const { extras } = await openWithPictures(page, tablet, LOOKS.sideways);
  const button = sheet(page).getByRole("button", { name: "Web search" });
  await tablet.press("Change picture");
  await expect(sheet(page).getByRole("button", { name: "New photo" })).toBeVisible();
  await expect(button).toHaveCount(0);
  await sheet(page).getByRole("button", { name: "Cancel" }).tap();
  await connect(page, tablet);
  for (const name of ["Google is connected", "Scan bag", "Add a coffee"])
    await page
      .getByRole("dialog", { name })
      .getByRole("button", { name: /^Close/ })
      .tap();
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const site = "https://cdn.example";
  const images = [`${site}/gone.png`, `${site}/front.png`, `${site}/back.png`];
  const found = JSON.stringify({ page: "https://www.harbor.example/products/kieni", images });
  const shop = "https://www.harbor.example/products/kieni";
  const answers = [
    // Nobody knows the shop, no page sells it, and no other page has it.
    '{"shops": []}',
    '{"pages": []}',
    '{"page": null, "images": []}',
    // The roaster's own shop is another kind, and so is the page's.
    '{"shops": ["https://other.example"]}',
    // A shop that doesn't say which photos it has.
    '{"pages": ["https://other.example/coffee/kieni"]}',
    found,
    // One that does, on a page that was found.
    '{"shops": []}',
    JSON.stringify({ pages: [shop] }),
    // And one that the AI knew.
    '{"shops": ["https://www.harbor.example"]}',
    "I can't see a bag.",
    JSON.stringify(LOOKS.script),
  ];
  const asked: string[] = [];
  await page.route("https://generativelanguage.googleapis.com/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    asked.push(request.postData()!);
    const json = { steps: [{ type: "model_output", content: [{ type: "text", text: answers.shift() }] }] };
    return route.fulfill({ headers, json });
  });
  const body = await page.screenshot();
  await page.route(`${site}/**`, (route) =>
    route.request().url().includes("gone")
      ? route.fulfill({ headers, contentType: "text/html", body: "It moved." })
      : route.fulfill({ headers, contentType: "image/png", body }),
  );
  await page.route("https://other.example/**", (route) =>
    route.fulfill({ headers, contentType: "text/html", body: "Another kind of shop." }),
  );
  await page.route(`${shop}.json`, (route) =>
    route.fulfill({ headers, json: { product: { images: [{ src: images[1] }] } } }),
  );
  await page.route("https://www.harbor.example/products.json?*", (route) =>
    route.fulfill({
      headers,
      json: { products: [{ title: "Kieni", images: [{ src: images[1] }, { src: images[2] }] }] },
    }),
  );
  const find = [undefined, "google_search", "url_context"];
  await tablet.press("Change picture");
  await attach(page, info, "80 web search");
  expect(await cutOff(page)).toEqual([]);
  await button.tap();
  const web = page.getByRole("dialog", { name: "Web search" });
  await expect(web.getByRole("alert")).toContainText("No photo of this bag was found.");
  await expect(web.getByRole("button", { name: "Use this" })).toHaveCount(0);
  await attach(page, info, "81 none");
  expect(await cutOff(page)).toEqual([]);
  await web.getByRole("button", { name: "Cancel" }).tap();
  await button.tap();
  await expect(web.getByRole("status")).toContainText("1 of 2, from harbor.example");
  await web.getByRole("button", { name: "Try another" }).tap();
  await expect(web.getByRole("status")).toContainText("2 of 2");
  await attach(page, info, "82 found");
  expect(await cutOff(page)).toEqual([]);
  await web.getByRole("button", { name: "Cancel" }).tap();
  await button.tap();
  await expect(web.getByRole("status")).toContainText("1 of 1, from harbor.example");
  await web.getByRole("button", { name: "Cancel" }).tap();
  await button.tap();
  await expect(web.getByRole("status")).toContainText("1 of 2, from harbor.example");
  await web.getByRole("button", { name: "Use this" }).tap();
  await expect(web.getByRole("alert")).toContainText("No bag could be seen in that photo.");
  await web.getByRole("button", { name: "Use this" }).tap();
  await expect(sheet(page).getByRole("button", { name: "Save" })).toBeVisible();
  // Nothing is kept until then.
  expect(extras()).toMatchObject({ ritual: { look: { shape: "bag", label: { shape: "arch" } } } });
  await sheet(page).getByRole("button", { name: "Save" }).tap();
  await expect(sheet(page)).toBeHidden();
  expect(extras()).toMatchObject({ ritual: { look: JSON.parse(JSON.stringify(readLook(LOOKS.script))) } });
  const ways = asked.map((each) => /url_context/.exec(each)?.[0] ?? /google_search/.exec(each)?.[0]);
  expect(ways.slice(0, 9)).toEqual([...find, ...find, ...find.slice(0, 2), undefined]);
});

test("with pictures off, nothing leads to them", async ({ page, tablet }) => {
  await open(tablet);
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Add picture" })).toHaveCount(0);
  await editKieni(page);
  await expect(page.getByRole("dialog", { name: "Edit Kieni" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bag picture" })).toHaveCount(0);
});

test("a picture is removed from one coffee, or from all of them", async ({ page, tablet }, info) => {
  const { decaid, extras } = await openWithPictures(page, tablet, LOOKS.sideways);
  decaid.coffees.service.add({ roaster: "Harbor", name: "Gedeb", extras: { ritual: { look: LOOKS.sticker } } });
  await tablet.reload();
  await tablet.reachText("Choose a coffee");
  await page.getByRole("button", { name: "Coffee", exact: true }).tap();
  await page.getByRole("button", { name: /^Harbor ?Kieni/ }).tap();
  await tablet.press("Change picture");
  await attach(page, info, "70 remove");
  expect(await cutOff(page)).toEqual([]);
  await sheet(page).getByRole("button", { name: "Remove" }).tap();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Add picture" })).toBeVisible();
  expect(extras()).toEqual({ ritual: { version: 1 }, another: { skin: "s" } });
  await tablet.press("Add picture");
  await expect(sheet(page).getByRole("button", { name: "Remove" })).toHaveCount(0);
  await sheet(page).getByRole("button", { name: "Cancel" }).tap();
  await expect(pictures(page)).toHaveCount(1);

  await tablet.press("Settings");
  await page.getByRole("button", { name: "Display", exact: true }).tap();
  await attach(page, info, "71 settings");
  expect(await cutOff(page)).toEqual([]);
  const asks = page.getByRole("dialog", { name: "Remove all bag pictures?" });
  await tablet.press("Remove all");
  await attach(page, info, "72 asks");
  expect(await cutOff(page)).toEqual([]);
  await asks.getByRole("button", { name: "Cancel" }).tap();
  await expect(asks).toBeHidden();
  const kept = () => JSON.stringify([...decaid.coffees.service.state.beans.values()].map((bean) => bean.extras));
  expect(kept()).toContain('"look"');
  await tablet.press("Remove all");
  await asks.getByRole("button", { name: "Remove all" }).tap();
  await expect(asks).toBeHidden();
  await expect(page.getByRole("button", { name: "Remove all" })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Bag pictures" })).toBeChecked();
  expect(kept()).not.toContain('"look"');
});
