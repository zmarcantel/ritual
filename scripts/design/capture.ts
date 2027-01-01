/**
 * Photographs Ritual for the design guide, in dark and in light: `npm run design:pictures`. It builds the skin, and uses it with
 * the mock Decaid from the tests. Give it names to take only those: `npm run design:pictures -- setup milk`.
 *
 * It also writes down where the marked parts are, and the skin's colors, so that the guide can't get them wrong.
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { build, preview } from "vite";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { play } from "../../test/mock/scenarios.ts";
import { startNetwork } from "../../test/e2e/network.ts";
import { API, Drive, TABLET } from "./drive.ts";
import { screens, type Screen } from "./screens.ts";

const root = join(import.meta.dirname, "../..");
const PICTURES = join(root, "guide/public/pictures");
const MEASURED = join(root, "guide/src/design/measured.json");
const TOKENS = join(root, "src/theme/tokens.css");
const SKIN = `${TABLET}:24800`;
/** As in `src/screens/welcomed.ts`. */
const WELCOMED_KEY = "ritual.welcomed";
/** The mock's clock begins then. */
const NOW = Date.UTC(2026, 0, 1, 8);

const SIZE = { width: 1133, height: 744 };
/** Sharp enough on a good screen at the width the guide shows them, without filling the repository. */
const SHARPNESS = 1.5;
const QUALITY = 82;
const CROP_MARGIN = 14;
const AT_ONCE = 6;
/** For one picture, in real time. Only here so that a mistake doesn't hang. */
const TIMEOUT_MS = 60_000;
const THEMES = ["dark", "light"] as const;
type Theme = (typeof THEMES)[number];

/** Left, top, width and height, as parts of the picture from 0 to 1. */
type Box = [number, number, number, number];
interface Picture {
  width: number;
  height: number;
  marks: Record<string, Box>;
}
interface Measured {
  colors: Record<Theme, Record<string, string>>;
  pictures: Record<string, Picture>;
}

const all: Record<string, Screen> = screens;
const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in all));
if (unknown.length > 0) throw new Error(`There are no screens called ${unknown.join(", ")}.`);
const names = wanted.length > 0 ? wanted : Object.keys(all);

/** Each picture has a tablet and a Decaid of its own, so what one does can't show in another. */
async function take(browser: Browser, skin: string, name: string, screen: Screen): Promise<Picture> {
  const mock = await MockDecaid.start({ skinOrigin: `http://${SKIN}` });
  const network = await startNetwork(
    new Map([
      [SKIN, skin],
      [API, mock.host],
    ]),
  );
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: SHARPNESS,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    timezoneId: "UTC",
    locale: "en-US",
    proxy: { server: network.url },
  });
  context.setDefaultTimeout(10_000);
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const decaid = play(mock, "normalShot", screen.machine);
    Object.assign(decaid.settings.service.state, { gatewayMode: "tracking", blockOnNoScale: true });
    screen.begin?.(decaid);
    if (!screen.isNew) await page.addInitScript(`localStorage.setItem("${WELCOMED_KEY}", "yes")`);
    await page.clock.install({ time: NOW });
    await page.clock.pauseAt(NOW + 1_000);
    await page.goto(`http://${SKIN}/`);
    const drive = new Drive(page, mock, decaid);
    await screen.go(drive);
    if (errors.length > 0) throw new Error(errors.join("\n"));
    return await photograph(page, name, screen);
  } finally {
    await context.close();
    await network.close();
    await mock.close();
  }
}

async function photograph(page: Page, name: string, screen: Screen): Promise<Picture> {
  // Nothing should look pressed or focused.
  await page.evaluate("document.activeElement?.blur()");
  await page.evaluate("document.fonts.ready.then(() => undefined)");
  const whole = { x: 0, y: 0, ...SIZE };
  let clip = whole;
  if (screen.crop) {
    const box = await boxOf(screen.crop(page));
    if (!box) throw new Error("nothing to crop to.");
    const x = Math.max(0, box.x - CROP_MARGIN);
    const y = Math.max(0, box.y - CROP_MARGIN);
    clip = {
      x,
      y,
      width: Math.min(SIZE.width, box.x + box.width + CROP_MARGIN) - x,
      height: Math.min(SIZE.height, box.y + box.height + CROP_MARGIN) - y,
    };
  }
  const marks: Record<string, Box> = {};
  for (const [mark, find] of Object.entries(screen.marks ?? {})) {
    const box = await boxOf(find(page));
    if (!box) throw new Error(`nothing on the screen for the mark "${mark}".`);
    marks[mark] = [
      round((box.x - clip.x) / clip.width),
      round((box.y - clip.y) / clip.height),
      round(box.width / clip.width),
      round(box.height / clip.height),
    ];
  }
  const devtools = await page.context().newCDPSession(page);
  for (const theme of THEMES) {
    await page.evaluate(`document.documentElement.dataset.theme = "${theme}"`);
    // Where the theme is chosen, the picture has to say so too, also behind a sheet, where nobody could tap it.
    const choice = page.getByRole("group", { name: "Theme" }).getByRole("button", { name: theme, exact: false });
    if (await choice.isVisible()) await choice.dispatchEvent("click");
    const { data } = await devtools.send("Page.captureScreenshot", {
      format: "webp",
      quality: QUALITY,
      clip: { ...clip, scale: 1 },
    });
    await writeFile(join(PICTURES, `${name}-${theme}.webp`), Buffer.from(data, "base64"));
  }
  return { width: Math.round(clip.width), height: Math.round(clip.height), marks };
}

/** Around everything that was found, because a part can be several things beside each other. */
async function boxOf(found: Locator) {
  const boxes = (await Promise.all((await found.all()).map((each) => each.boundingBox()))).filter(
    (box) => box !== null,
  );
  if (boxes.length === 0) return undefined;
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

const round = (part: number) => Math.round(part * 10_000) / 10_000;

/** The skin's colors by name. Light only has those that differ, and the rest are as in dark. */
async function colors(): Promise<Measured["colors"]> {
  const css = await readFile(TOKENS, "utf8");
  const colorsIn = (selector: string) => {
    const rule = css.split(`${selector} {`)[1]?.split("\n}")[0] ?? "";
    return Object.fromEntries([...rule.matchAll(/--([\w-]+): (#\w+);/g)].map(([, name, color]) => [name!, color!]));
  };
  const dark = colorsIn(":root");
  return { dark, light: { ...dark, ...colorsIn(':root[data-theme="light"]') } };
}

const withTimeout = <T>(work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("it took too long.")), TIMEOUT_MS);
  });
  return Promise.race([work, tooLong]).finally(() => clearTimeout(timer));
};

await mkdir(PICTURES, { recursive: true });
const before = JSON.parse(await readFile(MEASURED, "utf8")) as Measured;
const taken = new Map<string, Picture>();
const failed: string[] = [];

await build({ root, logLevel: "warn" });
// On any port that's free, so that it's never in the way of the tests or of a server that somebody is running.
const server = await preview({ root, logLevel: "warn", preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const { port } = server.httpServer.address() as AddressInfo;
const browser = await chromium.launch();
const waiting = [...names];
const work = async () => {
  for (let name = waiting.shift(); name !== undefined; name = waiting.shift()) {
    try {
      taken.set(name, await withTimeout(take(browser, `127.0.0.1:${port}`, name, all[name]!)));
    } catch (error) {
      // Playwright goes on for a page about how often it tried.
      const [what, , , where] = (error instanceof Error ? error.message : String(error)).split("\n");
      failed.push(`${name}: ${what} ${where ?? ""}`);
    }
  }
};
await Promise.all(Array.from({ length: AT_ONCE }, work));
await browser.close();
await server.close();

// In the order of the list, and without screens that aren't in it any more.
const pictures = Object.fromEntries(
  Object.keys(all).flatMap((name) => {
    const picture = taken.get(name) ?? before.pictures[name];
    return picture ? [[name, picture]] : [];
  }),
);
await writeFile(MEASURED, `${JSON.stringify({ colors: await colors(), pictures } satisfies Measured, null, 2)}\n`);
const kept = new Set(Object.keys(all).flatMap((name) => THEMES.map((theme) => `${name}-${theme}.webp`)));
for (const file of await readdir(PICTURES)) {
  if (file.endsWith(".webp") && !kept.has(file)) await rm(join(PICTURES, file));
}

console.log(`Took ${taken.size} of ${names.length} screens, in dark and light.`);
if (failed.length > 0) {
  console.error(failed.join("\n"));
  process.exitCode = 1;
}
