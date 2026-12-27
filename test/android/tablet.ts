// The emulator, as a tablet: what a person does to it, and the page that Decaid shows on it.

import { execFile } from "node:child_process";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { _android as android, type Locator, type Page } from "@playwright/test";
import { isOneOf } from "../../src/station/one-of.ts";
import { helpPlaywright } from "../e2e/old-browser-help.ts";

const run = promisify(execFile);

interface Tablet {
  readonly name: string;
  /** The one that these tablets really have, as far as we know. The guide's page on testing says where that's from. */
  readonly android: number;
  readonly width: number;
  readonly height: number;
  /** In dots per inch, as Android counts them: 160 is one screen pixel for each of the page's. */
  readonly density: number;
}
/** The smallest and the largest of the Decent tablets that Ritual is designed for. The guide's page on screens lists the rest. */
const TABLETS = {
  "m50-mini": { name: "Teclast M50 Mini", android: 14, width: 1340, height: 800, density: 213 },
  "tab-a9-plus": { name: "Samsung Galaxy Tab A9+", android: 16, width: 1920, height: 1200, density: 240 },
} as const satisfies Record<string, Tablet>;

/** Which of them the emulator is this time: `TABLET`, or else the smallest. */
export const TABLET: Tablet = chosen(process.env.TABLET ?? "m50-mini");

function chosen(name: string): Tablet {
  if (isOneOf(TABLETS, name)) return TABLETS[name];
  throw new Error(`There's no tablet called "${name}". There's ${Object.keys(TABLETS).join(" and ")}.`);
}

export const DECAID = "net.tadel.reaprime";
/** Decaid's API, here and on the tablet. */
const API = "tcp:8080";
/** Where the browser in Decaid's window can be asked about its pages. Any port that's free here. */
const BROWSER_PORT = 9333;

/** Android's own command. It's beside the emulator, wherever that's installed. */
const ADB = process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, "platform-tools/adb") : "adb";

/** Only an emulator, and never a tablet that happens to be plugged in: this removes Decaid, and all that's in it. */
async function emulator(): Promise<string> {
  const { stdout } = await run(ADB, ["devices"]);
  const [serial, another] = [...stdout.matchAll(/^(emulator-\d+)\s+device$/gm)].map(([, name]) => name!);
  if (!serial)
    throw new Error("There's no Android emulator running. The guide's page on testing says how to start one.");
  if (another) throw new Error("There's more than one Android emulator running. Stop the others first.");
  return serial;
}

export async function adb(...args: string[]): Promise<string> {
  const { stdout } = await run(ADB, ["-s", await emulator(), ...args], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

/** Makes the emulator the tablet. Before Decaid is open, because its browser would keep the density it started with. */
export async function becomeTablet(): Promise<void> {
  const { name, android, width, height, density } = TABLET;
  const version = Number((await adb("shell", "getprop", "ro.build.version.release")).trim());
  if (version !== android) throw new Error(`The emulator has Android ${version}, and a ${name} has ${android}.`);
  await adb("shell", "wm", "size", `${width}x${height}`);
  await adb("shell", "wm", "density", String(density));
  // The first time that an app fills the screen, Android covers it with a note on how to leave. This says it's been read.
  await adb("shell", "settings", "put", "secure", "immersive_mode_confirmations", "confirmed");
}

/** With nothing left of an earlier Decaid. */
export async function installDecaid(apk: string): Promise<void> {
  if ((await adb("shell", "pm", "list", "packages", DECAID)).includes(DECAID)) await adb("uninstall", DECAID);
  // With every permission, so that Android doesn't ask for them.
  await adb("install", "-g", apk);
  await adb("shell", "dumpsys", "deviceidle", "whitelist", `+${DECAID}`);
  await adb("forward", API, API);
}

/** Starts Decaid, or brings it back if it's in the background. */
export async function openDecaid(): Promise<void> {
  await adb("shell", "am", "start", "-W", "-n", `${DECAID}/.MainActivity`);
}

export async function closeDecaid(): Promise<void> {
  await adb("shell", "am", "force-stop", DECAID);
}

export async function goHome(): Promise<void> {
  await adb("shell", "input", "keyevent", "KEYCODE_HOME");
}

/** What's on the screen, as a picture. Playwright's own is only of the page, without what Decaid or Android puts on it. */
export async function picture(): Promise<Buffer> {
  const { stdout } = await run(ADB, ["-s", await emulator(), "exec-out", "screencap", "-p"], {
    encoding: "buffer",
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout;
}

/** A finger at that place on the screen, which goes through Android and Decaid before it gets to the page. */
export async function tapAt(x: number, y: number): Promise<void> {
  await adb("shell", "input", "tap", String(Math.round(x)), String(Math.round(y)));
}

/** A tap where the page says that something is. If Decaid shows the page somewhere else, it misses. */
export async function tap(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error("There's nothing there to tap.");
  const scale = await page.evaluate(() => devicePixelRatio);
  await tapAt((box.x + box.width / 2) * scale, (box.y + box.height / 2) * scale);
}

/** What Android can read out, and press, in Decaid's own screens. */
export async function buttonsOnScreen(): Promise<ReadonlyMap<string, { readonly x: number; readonly y: number }>> {
  const found = new Map<string, { x: number; y: number }>();
  // While something moves, Android can't say what's there.
  const xml = await adb("exec-out", "uiautomator", "dump", "/dev/tty").catch(() => "");
  for (const [node] of xml.matchAll(/<node [^>]*>/g)) {
    const bounds = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
    const name = /content-desc="([^"]+)"/.exec(node)?.[1] ?? /\btext="([^"]+)"/.exec(node)?.[1];
    if (!bounds || !name) continue;
    const [left, top, right, bottom] = bounds.slice(1).map(Number) as [number, number, number, number];
    found.set(name.replaceAll("&apos;", "'").replaceAll("&#39;", "'"), {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
    });
  }
  return found;
}

/** Whether Decaid is showing a skin now. Asked of the browser in its window, which says at once which pages it has. */
export async function isShowingSkin(): Promise<boolean> {
  try {
    const process = (await adb("shell", "pidof", DECAID)).trim();
    await adb("forward", `tcp:${BROWSER_PORT}`, `localabstract:webview_devtools_remote_${process}`);
    const response = await fetch(`http://127.0.0.1:${BROWSER_PORT}/json`);
    const pages = (await response.json()) as { url: string }[];
    return pages.some(({ url }) => isSkin(url));
  } catch {
    // Decaid hasn't started its browser yet.
    return false;
  }
}

/** Decaid also opens a page of its own first, to see whether the tablet can show a skin at all. */
const isSkin = (url: string) => url.startsWith("http://localhost:");

/** The page inside Decaid's window. Waits until there is one. */
export async function skinPage(): Promise<Page> {
  // Playwright waits for a page forever if there's none yet, so it's only asked once there is.
  while (!(await isShowingSkin())) await wait(500);
  const serial = await emulator();
  const device = (await android.devices()).find((each) => each.serial() === serial)!;
  const view = await device.webView({ pkg: DECAID });
  const page = (await view.page())
    .context()
    .pages()
    .find((each) => isSkin(each.url()));
  if (!page) throw new Error("Decaid is showing a skin, but Playwright can't find its page.");
  await page.waitForLoadState();
  // The browser on a tablet is old.
  await helpPlaywright(page);
  return page;
}
