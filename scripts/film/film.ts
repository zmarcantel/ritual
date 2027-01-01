// Makes the film in the README and the guide, and the banner above it: `npm run film`. The built skin makes a flat white, and its screens go on the tablet of a
// kitchen in 3D. `npm run film -- 3.5 12` only shows those seconds, as build/film/look/*.png.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { build, createServer, preview } from "vite";
import { machineParts } from "./cad.ts";
import { record } from "./record.ts";
import { FPS } from "./story.ts";

const root = join(import.meta.dirname, "../..");
const FOLDER = join(root, "build/film");
const FILM = join(root, "guide/public/film/flat-white.webp");
const BANNER = join(root, "guide/public/film/banner.webp");
const FRAMES = join(FOLDER, "frames.json");

/** The stage's own px, and how many of the film's each one is. */
const PAGE = { width: 1200, height: 1280 };
const SCALE = 2 / 3;
/** Below this, a picture leaves traces of the one before on what's dark, such as around a menu that opens. */
const QUALITY = 80;
/** Each is a browser with the whole kitchen in the graphics card. */
const AT_ONCE = 4;

const HOST = { host: "127.0.0.1", port: 0, strictPort: false };
const addressOf = (address: string | AddressInfo | null | undefined) => `127.0.0.1:${(address as AddressInfo).port}`;

const wanted = process.argv.slice(2).map(Number);
if (wanted.some((second) => !(second >= 0)))
  throw new Error("Give seconds of the film, such as 3.5, or nothing at all.");

await mkdir(join(FOLDER, "screen"), { recursive: true });
await machineParts(FOLDER);
// For a look at the stage, an earlier recording will do.
if (wanted.length === 0 || !existsSync(FRAMES)) {
  console.log("Recording Ritual…");
  await rm(join(FOLDER, "screen"), { recursive: true });
  await mkdir(join(FOLDER, "screen"));
  await build({ root, logLevel: "warn" });
  const server = await preview({ root, logLevel: "warn", preview: HOST });
  const browser = await chromium.launch();
  const frames = await record(browser, addressOf(server.httpServer.address()), join(FOLDER, "screen"));
  await browser.close();
  await server.close();
  await writeFile(FRAMES, JSON.stringify(frames));
}

const { length } = JSON.parse(await readFile(FRAMES, "utf8")) as unknown[];
const indexes =
  wanted.length > 0 ? wanted.map((second) => Math.round(second * FPS)) : Array.from({ length }, (_, i) => i);
const folder = join(FOLDER, wanted.length > 0 ? "look" : "film");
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
// Without this it draws on the processor, which takes many times as long.
const browser = await chromium.launch({ args: process.platform === "darwin" ? ["--use-angle=metal"] : [] });
const waiting = [...indexes];
const work = async () => {
  const page = await browser.newPage({ viewport: PAGE, deviceScaleFactor: SCALE });
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto(`http://${addressOf(stage.httpServer?.address())}/`);
  await page.waitForFunction("globalThis.stage !== undefined");
  for (let index = waiting.shift(); index !== undefined; index = waiting.shift()) {
    await page.evaluate(`stage.show(${index / FPS})`);
    await page.screenshot({ path: fileOf(index) });
  }
};
await Promise.all(Array.from({ length: Math.min(AT_ONCE, indexes.length) }, work));
if (wanted.length === 0) await takeBanner();
await browser.close();
await stage.close();

/** It's shown smaller than it is, so that it's sharp on every screen. */
async function takeBanner(): Promise<void> {
  const size = { width: 1280, height: 400 };
  const SHARPNESS = 1.5;
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: SHARPNESS });
  await page.goto(`http://${addressOf(stage.httpServer?.address())}/banner.html`);
  await page.waitForFunction("globalThis.stage !== undefined");
  const devtools = await page.context().newCDPSession(page);
  const { data } = await devtools.send("Page.captureScreenshot", {
    format: "webp",
    quality: 90,
    clip: { x: 0, y: 0, ...size, scale: SHARPNESS },
  });
  await mkdir(join(BANNER, ".."), { recursive: true });
  await writeFile(BANNER, Buffer.from(data, "base64"));
}

if (wanted.length > 0) console.log(`They're in ${folder}`);
else {
  console.log("Making the film…");
  await mkdir(join(FILM, ".."), { recursive: true });
  // A whole picture at least every second. Those between only have what changed.
  const options = [
    "-loop",
    "0",
    "-kmin",
    "9",
    "-kmax",
    `${FPS}`,
    "-lossy",
    "-q",
    `${QUALITY}`,
    "-m",
    "4",
    "-d",
    `${1_000 / FPS}`,
  ];
  try {
    await promisify(execFile)("img2webp", [...options, ...indexes.map(fileOf), "-o", FILM], { maxBuffer: 1e8 });
  } catch (error) {
    throw new Error("img2webp makes the film. It comes with `brew install webp`, or `apt install webp`.", {
      cause: error,
    });
  }
  const { size } = await stat(FILM);
  console.log(`${FILM}: ${(length / FPS).toFixed(1)} seconds, ${(size / 1e6).toFixed(1)}MB`);
}
