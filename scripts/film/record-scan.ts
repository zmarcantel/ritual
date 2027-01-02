// Scans a bag for the film, with the tablet's camera and with a phone. All pages are Ritual's own, and the coffee goes from one to the other
// as it would at home. Only the AI is made up, and what the tablet's camera sees.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { Simulation } from "../../test/mock/simulate.ts";
import { TABLET, type Drive } from "../design/drive.ts";
import { NOW } from "../design/tablet.ts";
import { bagSvg, FRIEND_BLEND, GOOD_VIBES } from "./coffees.ts";
import type { Recorder } from "./recorder.ts";
import { setTimeout as sleep } from "node:timers/promises";
import { LINK_AT, SHUTTER_AT, type ScanScene } from "./scan.ts";
import type { Box } from "./story.ts";

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

/** One coffee, and bags have pictures. */
export function begin({ coffees, info, store }: Simulation): void {
  // It's in the code, and the phone goes there.
  info.service.state.localIp = TABLET;
  const bean = coffees.service.add(
    { roaster: "Greater Goods", name: "Good Vibes", country: "Brazil" },
    { weight: 300, weightRemaining: 162, roastDate: daysAgo(10) },
  );
  bean.extras = { ritual: { version: 1, look: GOOD_VIBES } };
  store.service.state.kept.ritual = {
    preferences: { bagPictures: true },
    shelf: {
      chosen: bean.id,
      usual: bean.id,
      recipes: { [bean.id]: { dose: 18, targetYield: 36, temperature: 90 } },
      grinds: { [bean.id]: { without: "2.4" } },
    },
  };
}

/** What an AI says about this bag. */
const ANSWER = {
  ritual: 1,
  photo: true,
  roaster: "Creature Coffee",
  name: "Friend Blend",
  country: "Guatemala, Costa Rica, Ethiopia",
  region: null,
  variety: [],
  process: "Washed, Natural",
  roastLevel: "medium",
  roastDate: daysAgo(9).slice(0, 10),
  weightGrams: 309,
  tastingNotes: ["Chocolate torte", "Black cherry"],
  fromWeb: ["country", "process"],
  look: FRIEND_BLEND,
};

const AI = "https://api.anthropic.com/v1/**";
/** The AI takes until `isRead` to read the bag. */
async function giveKey({ page, press }: Pick<Drive, "page" | "press">, isRead: Promise<void>): Promise<void> {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route(AI, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ headers });
    if (request.method() === "GET")
      return route.fulfill({ headers, json: { data: [{ id: "claude-haiku-5-5", line: "haiku" }] } });
    await isRead;
    const { look, ...details } = ANSWER;
    // It's asked about the picture apart from the details, and only those need the web.
    const text = JSON.stringify(request.postData()?.includes('"tools"') ? details : look);
    return route.fulfill({ headers, json: { content: [{ type: "text", text }], stop_reason: "end_turn" } });
  });
  await press("Add a coffee", "Scan bag", "Set up automatic scanning", /^Claude/, "Open link on tablet");
  await page.getByLabel("The key").fill("a-made-up-key-0123456789");
  const connected = page.getByRole("dialog", { name: "Claude is connected" });
  await connected.getByRole("button", { name: "Close" }).tap();
  await page
    .getByRole("dialog", { name: "Scan bag" })
    .getByRole("button", { name: /^(?:Close|Cancel)$/ })
    .first()
    .tap();
  await page.getByRole("dialog", { name: "Add a coffee" }).getByRole("button", { name: "Close" }).tap();
}

/** What the tablet's camera sees. `hold(part)` has the bag come up in front of it. */
const camera = (bag: string) => `{
  const drawn = document.createElement("canvas");
  [drawn.width, drawn.height] = [1600, 1200];
  const pen = drawn.getContext("2d");
  const bag = new Image();
  bag.src = "data:image/svg+xml," + encodeURIComponent(${JSON.stringify(bag)}.replace("<svg ", '<svg width="700" height="1000" '));
  const draw = (part) => {
    const wall = pen.createLinearGradient(0, 0, 0, 1200);
    wall.addColorStop(0, "#8d9a9f");
    wall.addColorStop(1, "#5d6a70");
    pen.fillStyle = wall;
    pen.fillRect(0, 0, 1600, 1200);
    const up = part * part * (3 - 2 * part);
    pen.save();
    pen.translate(800 + 260 * (1 - up), 620 + 1250 * (1 - up));
    pen.rotate(0.03 + 0.25 * (1 - up));
    pen.shadowColor = "rgb(0 0 0 / 45%)";
    pen.shadowBlur = 60;
    pen.drawImage(bag, -350, -500, 700, 1000);
    pen.restore();
  };
  draw(0);
  // The picture that's taken of the page has to have it, and a video shows it a moment later.
  globalThis.hold = (part) =>
    new Promise((shown) => {
      const video = document.querySelector("video");
      if (video) video.requestVideoFrameCallback(() => shown());
      else shown();
      draw(part);
    });
  const getUserMedia = async () => {
    const stream = drawn.captureStream(60);
    draw(0);
    return stream;
  };
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  bag.decode();
}`;

async function chatPage(): Promise<string> {
  const { look: _, ...details } = ANSWER;
  const page = await readFile(join(import.meta.dirname, "chat.html"), "utf8");
  return page
    .replace("BAG", bagSvg(FRIEND_BLEND))
    .replace("ANSWER", JSON.stringify(details, null, 1).split("\n").slice(0, 12).join("\n"));
}

const around = async (part: Locator, space: number): Promise<Box> => {
  const box = await part.boundingBox();
  if (!box) throw new Error("There's nothing to put a mark around.");
  return {
    left: box.x - space,
    top: box.y - space,
    right: box.x + box.width + space,
    bottom: box.y + box.height + space,
  };
};

type Film = Recorder<ScanScene>;
const first = (d: Drive, name: string | RegExp) => d.button(name).first();
/** What's around the coffee's name, its picture, and where it's from. */
const SAVED: Box = { left: 455, top: 86, right: 1006, bottom: 222 };

/** From "Is this right?" to the coffee's own page. */
async function check(
  d: Drive,
  r: Film,
  [check, save, saved]: readonly [ScanScene, ScanScene, ScanScene],
): Promise<void> {
  const sheet = d.page.getByRole("dialog", { name: "Is this right?" });
  await d.until(async () => {
    await d.page.clock.runFor(100);
    return sheet.isVisible();
  });
  const [whole, top, bottom] = [
    await around(sheet, -12),
    await around(sheet.getByText("Roaster", { exact: true }), 5),
    await around(sheet.getByText("Variety", { exact: true }), 9),
  ];
  await r.film(check, 2.8, { ...whole, top: top.top, bottom: bottom.bottom });
  await r.tap(save, sheet.getByRole("button", { name: "Save coffee" }));
  await d.page.getByRole("heading", { name: "Friend Blend" }).waitFor();
  for (let count = 0; count < 15; count++) await r.pass(40);
  await r.film(saved, 3, SAVED);
}

export async function scanBag(d: Drive, r: Film, openPhone: () => Promise<Page>): Promise<void> {
  await d.press("Coffee");
  const before = new Set(d.decaid.coffees.service.state.beans.keys());
  await withTablet(d, r);

  await r.film("without", 0.4);
  // Nobody sees this: the coffee was never added, and there's no key.
  const { beans, batches } = d.decaid.coffees.service.state;
  for (const id of beans.keys()) if (!before.has(id)) beans.delete(id);
  for (const [id, { beanId }] of batches) if (!before.has(beanId)) batches.delete(id);
  await d.page.evaluate(
    `Object.keys(localStorage).forEach((name) => name.endsWith(".welcomed") || localStorage.removeItem(name))`,
  );
  await d.page.unroute(AI);
  await d.reload();
  await first(d, "Coffee").waitFor();
  await d.press("Coffee", "Add a coffee", "Scan bag");
  for (let count = 0; count < 20; count++) await r.pass(100);
  await r.film("without", 1.6);

  await withPhone(d, r, openPhone);
}

async function withTablet(d: Drive, r: Film): Promise<void> {
  const { promise: isRead, resolve: answer } = Promise.withResolvers<void>();
  await giveKey({ page: d.page, press: (...names) => d.press(...names) }, isRead);
  await d.page.evaluate(camera(bagSvg(FRIEND_BLEND)));
  for (let count = 0; count < 40; count++) await r.pass(100);

  await r.film("hello", 2);
  await r.tap("add", first(d, "Add a coffee"));
  await r.film("form", 0.4);
  await r.tap("scanBag", first(d, "Scan bag"));
  const view = d.page.getByRole("dialog", { name: "Scan bag" });
  await view.getByText("Tap anywhere to take the photo").waitFor();
  // A video that misses a picture doesn't say so.
  const hold = (part: number) => Promise.race([d.page.evaluate(`hold(${part})`).then(() => undefined), sleep(300)]);
  await r.film("camera", 0.8, undefined, () => hold(0));
  await r.film("holdUp", 1.7, undefined, (part) => hold(Math.min(1, part / 0.75)));
  await r.touch("tapAnywhere", d.page, { x: 250, y: 520 }, async () => {
    await d.page.touchscreen.tap(250, 520);
    await view.getByText(/is reading the bag/).waitFor();
  });
  await r.film("readHere", 1.8);
  answer();
  await check(d, r, ["checkHere", "saveHere", "savedHere"]);
}

async function withPhone(d: Drive, r: Film, openPhone: () => Promise<Page>): Promise<void> {
  const code = d.page.getByRole("img", { name: "A code for your phone's camera" });
  await r.film("orPhone", 2.4, await around(code, 9));

  const link = await code.getAttribute("data-text");
  if (!link) throw new Error("The code has no address.");
  const phone = await openPhone();
  r.phone = phone;
  await r.film("phoneComes", 1.1);
  await r.film("scansCode", 0.9);
  await phone.route("https://claude.ai/**", async (route) =>
    route.fulfill({ contentType: "text/html", body: await chatPage() }),
  );
  await r.touch("openLink", phone, LINK_AT, async () => {
    await phone.goto(link);
  });
  await r.film("phonePage", 2);
  await r.tap("openAi", phone.getByRole("link", { name: "Copy and open Claude" }));
  await phone.waitForURL("https://claude.ai/**");
  await r.film("question", 1.5);

  const show = async (now: string) => {
    await phone.evaluate(`document.body.dataset.now = "${now}"`);
  };
  await r.film("toBag", 1.5);
  await r.touch("takePhoto", phone, SHUTTER_AT, async () => show("reading"));
  await r.film("flash", 0.3);
  await r.film("fromBag", 1.3);
  await r.film("reading", 0.8);
  await show("answer");
  await r.film("answer", 1.5);
  await r.tap("copy", phone.getByRole("button", { name: "Copy" }));

  await phone.goBack();
  const field = phone.getByLabel("The AI's answer");
  await field.scrollIntoViewIfNeeded();
  await r.film("pasteHere", 0.9);
  await r.tap("paste", field, () => field.fill(JSON.stringify(ANSWER)));
  await phone.getByText("It's on your tablet").waitFor();
  await r.film("sent", 1.3);
  await r.film("phoneGoes", 1);
  r.phone = undefined;

  await check(d, r, ["check", "save", "saved"]);
}
