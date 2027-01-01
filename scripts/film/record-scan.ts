// Scans a bag with a phone, for the film. Both pages are Ritual's own, and the coffee goes from one to the other as it would at home. Only
// the AI is made up.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { Simulation } from "../../test/mock/simulate.ts";
import { TABLET, type Drive } from "../design/drive.ts";
import { NOW } from "../design/tablet.ts";
import { bagSvg, FRIEND_BLEND, GOOD_VIBES } from "./coffees.ts";
import type { Recorder } from "./recorder.ts";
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

export async function scanBag(d: Drive, r: Recorder<ScanScene>, openPhone: () => Promise<Page>): Promise<void> {
  const first = (name: string | RegExp) => d.button(name).first();
  await d.press("Coffee");
  for (let count = 0; count < 40; count++) await r.pass(100);

  await r.film("hello", 2.4);
  await r.tap("add", first("Add a coffee"));
  await r.film("form", 0.5);
  await r.tap("scanBag", first("Scan bag"));
  await r.film("scanBag", 0.9);
  const code = d.page.getByRole("img", { name: "A code for your phone's camera" });
  await r.film("ownKey", 2.6, await around(first("Set up automatic scanning"), 9));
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
  await r.film("check", 3.4, { ...whole, top: top.top, bottom: bottom.bottom });
  await r.tap("save", sheet.getByRole("button", { name: "Save coffee" }));
  const title = d.page.getByRole("heading", { name: "Friend Blend" });
  await title.waitFor();
  for (let count = 0; count < 15; count++) await r.pass(40);
  await r.film("saved", 4, {
    left: 455,
    top: 86,
    right: 1006,
    bottom: 222,
  });
}
