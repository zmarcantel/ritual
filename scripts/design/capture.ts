/**
 * Photographs every screen of the prototype for the design guide, in dark and in light: `npm run design:pictures`.
 * Give it names to take only those: `npm run design:pictures -- setup milk`.
 *
 * It also writes down where the marked parts are, and the prototype's colors, so that the guide can't get them wrong.
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { Drive } from "./drive.ts";
import { screens, type Screen } from "./screens.ts";

const root = join(import.meta.dirname, "../..");
const PICTURES = join(root, "guide/public/pictures");
const MEASURED = join(root, "guide/src/design/measured.json");
const PROTOTYPE = pathToFileURL(join(root, "guide/public/prototype/index.html")).href;

const SIZE = { width: 1133, height: 744 };
/** Sharp enough on a good screen at the width the guide shows them, without filling the repository. */
const SHARPNESS = 1.5;
const QUALITY = 82;
const CROP_MARGIN = 14;
const THEMES = ["dark", "light"] as const;
type Theme = (typeof THEMES)[number];

/** Left, top, width and height, as parts of the picture from 0 to 1. */
type Box = [number, number, number, number];

interface Measured {
  colors: Record<Theme, Record<string, string>>;
  pictures: Record<string, { width: number; height: number; marks: Record<string, Box> }>;
}

/** A new page for each picture: one that goes somewhere again first repeats all the time that has passed on its clock. */
async function open(browser: Browser, theme: Theme): Promise<Page> {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: SHARPNESS });
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.clock.install({ time: new Date("2026-12-26T07:42:00") });
  await page.clock.pauseAt(new Date("2026-12-26T07:43:00"));
  await page.goto(PROTOTYPE);
  // The row of buttons that pretends to be the machine isn't part of the design.
  await page.addStyleTag({
    content: "#bar{display:none!important}*{transition:none!important;caret-color:transparent!important}",
  });
  const fonts = await page.evaluate("document.fonts.load('600 20px Geist').then((found) => found.length)");
  if (fonts === 0) throw new Error("The Geist typeface didn't load.");
  await page.evaluate("dispatchEvent(new Event('resize'))");
  if (theme === "light") await new Drive(page).tap("theme");
  return page;
}

async function photograph(
  page: Page,
  name: string,
  theme: Theme,
  screen: Screen,
): Promise<Measured["pictures"][string]> {
  await screen.go(new Drive(page));
  // Nothing should look pressed or focused.
  await page.evaluate("document.activeElement?.blur()");

  const whole = { x: 0, y: 0, ...SIZE };
  let clip = whole;
  if (screen.crop) {
    const box = await boxOf(page.locator(screen.crop));
    if (!box) throw new Error(`${name}: nothing to crop to.`);
    clip = {
      x: box.x - CROP_MARGIN,
      y: Math.max(0, box.y - CROP_MARGIN),
      width: box.width + 2 * CROP_MARGIN,
      height: box.height + 2 * CROP_MARGIN,
    };
  }

  const marks: Record<string, Box> = {};
  for (const [mark, selector] of Object.entries(screen.marks ?? {})) {
    const box = await boxOf(page.locator(selector));
    if (!box) throw new Error(`${name}: nothing on the screen for the mark "${mark}".`);
    marks[mark] = [
      round((box.x - clip.x) / clip.width),
      round((box.y - clip.y) / clip.height),
      round(box.width / clip.width),
      round(box.height / clip.height),
    ];
  }

  const devtools = await page.context().newCDPSession(page);
  const { data } = await devtools.send("Page.captureScreenshot", {
    format: "webp",
    quality: QUALITY,
    clip: { ...clip, scale: 1 },
  });
  await writeFile(join(PICTURES, `${name}-${theme}.webp`), Buffer.from(data, "base64"));
  return { width: Math.round(clip.width), height: Math.round(clip.height), marks };
}

/** Where something is. The prototype may redraw it between finding and measuring it, and then it has to be found again. */
async function boxOf(locator: Locator) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const box = await locator
      .first()
      .boundingBox({ timeout: 2000 })
      .catch(() => null);
    if (box) return box;
  }
  return null;
}

const round = (part: number) => Math.round(part * 10_000) / 10_000;

/** The colors by name, as the prototype's page has them. */
async function colorsOf(page: Page): Promise<Record<string, string>> {
  const found: unknown = await page.evaluate(`(() => {
    const names = new Set();
    for (const sheet of document.styleSheets) {
      let rules = [];
      try { rules = [...sheet.cssRules]; } catch {}
      for (const rule of rules) if (rule.selectorText?.startsWith("#stage")) for (const name of rule.style) if (name.startsWith("--")) names.add(name);
    }
    const style = getComputedStyle(document.getElementById("stage"));
    return Object.fromEntries([...names].map((name) => [name.slice(2), style.getPropertyValue(name).trim()]));
  })()`);
  return found as Record<string, string>;
}

const all: Record<string, Screen> = screens;
const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in all));
if (unknown.length > 0) throw new Error(`There are no screens called ${unknown.join(", ")}.`);
const names = wanted.length > 0 ? wanted : Object.keys(all);

await mkdir(PICTURES, { recursive: true });
const measured: Measured =
  wanted.length > 0
    ? (JSON.parse(await readFile(MEASURED, "utf8")) as Measured)
    : { colors: { dark: {}, light: {} }, pictures: {} };

const browser = await chromium.launch();
const failed: string[] = [];
for (const theme of THEMES) {
  for (const name of names) {
    const screen = all[name];
    if (!screen) continue;
    const page = await open(browser, theme);
    try {
      if (name === names[0]) measured.colors[theme] = await colorsOf(page);
      measured.pictures[name] = await photograph(page, name, theme, screen);
    } catch (error) {
      failed.push(`${name}, ${theme}: ${error instanceof Error ? error.message : String(error)}`);
    }
    await page.close();
  }
}
await browser.close();

if (wanted.length === 0) {
  // Pictures of screens that aren't listed any more.
  const kept = new Set(names.flatMap((name) => THEMES.map((theme) => `${name}-${theme}.webp`)));
  for (const file of await readdir(PICTURES)) {
    if (file.endsWith(".webp") && !kept.has(file)) await rm(join(PICTURES, file));
  }
}
await writeFile(MEASURED, `${JSON.stringify(measured, null, 2)}\n`);

console.log(
  `Took ${names.length - new Set(failed.map((line) => line.split(",")[0])).size} of ${names.length} screens, in dark and light.`,
);
if (failed.length > 0) {
  console.error(failed.join("\n"));
  process.exitCode = 1;
}
