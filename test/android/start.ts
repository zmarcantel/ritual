// Runs once, before the tests: puts Decaid and the built skin on the emulator, and gets through Decaid's first run.

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { syncApp, type DecaidLock } from "../../scripts/decaid/sync.ts";
import { ask, installSkin, request } from "../real/decaid.ts";
import { say, step } from "./progress.ts";
import {
  adb,
  becomeTablet,
  buttonsOnScreen,
  closeDecaid,
  installDecaid,
  isShowingSkin,
  openDecaid,
  picture,
  skinPage,
  TABLET,
  tapAt,
} from "./tablet.ts";

const root = join(import.meta.dirname, "../..");
const readJson = async (path: string) => JSON.parse(await readFile(join(root, path), "utf8"));

/**
 * What to press in Decaid's own screens when it's new. If a new Decaid has another screen, this stops there. The log says
 * what's on it, and build/android-stuck.png shows it.
 */
const FIRST_RUN: readonly string[] = ["Get Started", "Continue offline", "Skip for now"];
/**
 * On a note at the bottom of any skin, about how to leave it. It covers Stop, and stays until it's pressed: Decaid means it to
 * go after 10 seconds, but its Flutter no longer does that for a note with a button.
 */
const HOW_TO_LEAVE = "Don't show again";

export default async function start(): Promise<() => Promise<void>> {
  const lock: DecaidLock = await readJson("decaid.lock.json");
  const { version } = await readJson("package.json");

  await becomeTablet();
  say(`The tablet: ${TABLET.name}, with Android ${TABLET.android}`);
  // How old it is decides what Ritual may use, so it's good to know which one a run had.
  say(`Its browser: ${/Current WebView package.*/.exec(await adb("shell", "dumpsys", "webviewupdate"))?.[0]}`);
  const apk = await step("Downloading Decaid", () => syncApp(lock, "android", join(root, ".decaid")));
  await step("Installing Decaid", () => installDecaid(apk));
  try {
    await step("Starting Decaid", async () => {
      await openDecaid();
      await answers();
    });
    await ask("POST", "/settings", { simulatedDevices: ["machine", "scale"], gatewayMode: "tracking" });
    // It can't install a skin before that, so it shows its own first.
    await step("Getting through Decaid's first run, until it shows a skin", getThroughFirstRun);
    await step("Installing Ritual", () =>
      installSkin(join(root, `build/ritual-v${version}.zip`), async (port) => {
        await adb("reverse", `tcp:${port}`, `tcp:${port}`);
      }),
    );
    await step("Starting Decaid again, until it shows Ritual", async () => {
      await closeDecaid();
      await openDecaid();
      await skinPage();
    });
    await step(`Pressing "${HOW_TO_LEAVE}" on Decaid's note about leaving a skin`, dismissNote);
  } catch (error) {
    await writeFile(join(root, "build/android-stuck.png"), await picture());
    await saveLog();
    throw error;
  }

  return async () => {
    await saveLog();
    await closeDecaid();
  };
}

const saveLog = async () => writeFile(join(root, "build/android.log"), await adb("logcat", "-d"));

async function answers(): Promise<void> {
  // Until Decaid listens, Android accepts the connection and drops it.
  while (!(await request("GET", "/settings").catch(() => undefined))) await wait(500);
}

async function getThroughFirstRun(): Promise<void> {
  let before = "";
  // Looked at first, because Android waits for the screen to stand still before it says what's there, and a skin never does.
  while (!(await isShowingSkin())) {
    const buttons = await buttonsOnScreen();
    const now = [...buttons.keys()].join(" | ");
    if (now && now !== before) say(`  on screen: ${now.replaceAll("&#10;", " ").slice(0, 200)}`);
    before = now || before;
    const name = FIRST_RUN.find((each) => buttons.has(each));
    if (name) {
      say(`  pressing "${name}"`);
      const { x, y } = buttons.get(name)!;
      await tapAt(x, y);
    }
    await wait(500);
  }
}

async function dismissNote(): Promise<void> {
  const page = await skinPage();
  const hide = (hidden: boolean) =>
    page.evaluate((is) => (document.documentElement.style.display = is ? "none" : ""), hidden);
  // Android only says what's on screen once it stands still, and Ritual always has a number that moves.
  await hide(true);
  let place;
  while (!(place = (await buttonsOnScreen()).get(HOW_TO_LEAVE))) await wait(500);
  await tapAt(place.x, place.y);
  await hide(false);
}
