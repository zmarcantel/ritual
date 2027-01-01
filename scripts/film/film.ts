// Makes the films in the README and the guide, and the banner above them: `npm run film`. The built skin is recorded, and its screens go on
// the tablet of a kitchen in 3D. `npm run film -- scan` only makes that one. With seconds after it, as in `scan 3.5 12`, it shows only
// those, as build/film/scan/look/*.png.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium, type Browser } from "@playwright/test";
import { build, createServer, preview } from "vite";
import { openTablet } from "../design/tablet.ts";
import { machineParts } from "./cad.ts";
import { begin as beginFlatWhite, makeFlatWhite } from "./record-flat-white.ts";
import { begin as beginScan, scanBag } from "./record-scan.ts";
import type { Scene } from "./flat-white.ts";
import type { ScanScene } from "./scan.ts";
import { Recorder } from "./recorder.ts";
import { FILMS, FPS, isFilm, type Film, type Frame } from "./story.ts";

const root = join(import.meta.dirname, "../..");
const FOLDER = join(root, "build/film");
const MADE = join(root, "guide/public/film");

/** The stage's own px, and how many of the film's each one is. */
const PAGE = { width: 1200, height: 1280 };
const SCALE = 2 / 3;
/** Of the recorded tablet. The camera comes close to it, so it's sharper than the page needs. */
const SHARPNESS = 1.5;
/** Below this, a picture leaves traces of the one before on what's dark, such as around a menu that opens. */
const QUALITY = 80;
/** Each is a browser with the whole kitchen in the graphics card. */
const AT_ONCE = 4;

const HOST = { host: "127.0.0.1", port: 0, strictPort: false };
const addressOf = (address: string | AddressInfo | null | undefined) => `127.0.0.1:${(address as AddressInfo).port}`;

const [name, ...rest] = process.argv.slice(2);
if (name !== undefined && !isFilm(name)) throw new Error(`There's no film "${name}", only ${FILMS.join(" and ")}.`);
const seconds = rest.map(Number);
if (seconds.some((second) => !(second >= 0))) throw new Error("After the film, give seconds of it, such as 3.5.");

await mkdir(FOLDER, { recursive: true });
await machineParts(FOLDER);
await mkdir(MADE, { recursive: true });
let isBuilt = false;
for (const film of name ? [name] : FILMS) {
  // For a look at the stage, an earlier recording will do.
  if (seconds.length === 0 || !existsSync(join(FOLDER, film, "frames.json"))) await recordFilm(film);
  const frames = JSON.parse(await readFile(join(FOLDER, film, "frames.json"), "utf8")) as Frame<string>[];
  const indexes = seconds.length > 0 ? seconds.map((second) => Math.round(second * FPS)) : [...frames.keys()];
  const pictures = await photograph(film, indexes);
  if (seconds.length === 0) await putTogether(film, pictures);
}

/** What happens on the screens, in the built skin. */
async function recordFilm(film: Film): Promise<void> {
  console.log(`Recording Ritual for "${film}"…`);
  const folder = join(FOLDER, film);
  await rm(folder, { recursive: true, force: true });
  for (const screen of ["tablet", "phone"]) await mkdir(join(folder, screen), { recursive: true });
  if (!isBuilt) await build({ root, logLevel: "warn" });
  isBuilt = true;
  const server = await preview({ root, logLevel: "warn", preview: HOST });
  const browser = await chromium.launch();
  const begin = film === "scan" ? beginScan : beginFlatWhite;
  const skin = addressOf(server.httpServer.address());
  const tablet = await openTablet(browser, skin, { begin, sharpness: SHARPNESS, moves: true });
  try {
    await writeFile(join(folder, "frames.json"), JSON.stringify(await play(film, tablet, folder)));
    tablet.check();
  } finally {
    await tablet.close();
    await browser.close();
    await server.close();
  }
}
async function play(film: Film, { drive, openPhone }: Awaited<ReturnType<typeof openTablet>>, folder: string) {
  if (film === "scan") {
    const recorder = new Recorder<ScanScene>(drive, folder);
    await scanBag(drive, recorder, openPhone);
    return recorder.frames;
  }
  const recorder = new Recorder<Scene>(drive, folder);
  await makeFlatWhite(drive, recorder);
  return recorder.frames;
}

/** Takes these pictures of the kitchen, and says where they are. */
async function photograph(film: Film, indexes: readonly number[]): Promise<readonly string[]> {
  const isLook = seconds.length > 0;
  const folder = join(FOLDER, film, isLook ? "look" : "film");
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder);
  const fileOf = (index: number) => join(folder, `${String(index).padStart(4, "0")}.png`);
  console.log(`Taking ${indexes.length} pictures of the stage…`);
  const stage = await createServer({
    root: join(import.meta.dirname, "stage"),
    configFile: false,
    logLevel: "warn",
    publicDir: FOLDER,
    // The font is the skin's.
    server: { ...HOST, hmr: false, watch: null, fs: { allow: [root] } },
  });
  await stage.listen();
  const address = `http://${addressOf(stage.httpServer?.address())}`;
  // Without this it draws on the processor, which takes many times as long.
  const browser = await chromium.launch({ args: process.platform === "darwin" ? ["--use-angle=metal"] : [] });
  const waiting = [...indexes];
  const work = async () => {
    const page = await browser.newPage({ viewport: PAGE, deviceScaleFactor: SCALE });
    page.on("pageerror", (error) => console.error(error.message));
    await page.goto(`${address}/?film=${film}`);
    await page.waitForFunction("globalThis.stage !== undefined");
    for (let index = waiting.shift(); index !== undefined; index = waiting.shift()) {
      await page.evaluate(`stage.show(${index})`);
      await page.screenshot({ path: fileOf(index) });
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, indexes.length) }, work));
  // It's the last moment of this film.
  if (film === "flat-white" && !isLook) await takeBanner(browser, address);
  await browser.close();
  await stage.close();
  if (isLook) console.log(`They're in ${folder}`);
  return indexes.map(fileOf);
}

/** It's shown smaller than it is, so that it's sharp on every screen. */
async function takeBanner(browser: Browser, address: string): Promise<void> {
  const size = { width: 1280, height: 400 };
  const SHARP = 1.5;
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: SHARP });
  await page.goto(`${address}/banner.html`);
  await page.waitForFunction("globalThis.stage !== undefined");
  const devtools = await page.context().newCDPSession(page);
  const { data } = await devtools.send("Page.captureScreenshot", {
    format: "webp",
    quality: 90,
    clip: { x: 0, y: 0, ...size, scale: SHARP },
  });
  await writeFile(join(MADE, "banner.webp"), Buffer.from(data, "base64"));
}

async function putTogether(film: Film, pictures: readonly string[]): Promise<void> {
  console.log("Making the film…");
  const file = join(MADE, `${film}.webp`);
  // A whole picture at least every second. Those between only have what changed.
  const whole = ["-kmin", "9", "-kmax", `${FPS}`];
  const look = ["-loop", "0", "-lossy", "-q", `${QUALITY}`, "-m", "4", "-d", `${1_000 / FPS}`];
  try {
    await promisify(execFile)("img2webp", [...whole, ...look, ...pictures, "-o", file], { maxBuffer: 1e8 });
  } catch (error) {
    throw new Error("img2webp makes the film. It comes with `brew install webp`, or `apt install webp`.", {
      cause: error,
    });
  }
  const { size } = await stat(file);
  console.log(`${file}: ${(pictures.length / FPS).toFixed(1)} seconds, ${(size / 1e6).toFixed(1)}MB`);
}
