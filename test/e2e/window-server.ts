// Keeps the tests in WebKit from crashing a Mac's window server, which logs out whoever uses the Mac.
//
// While a Mac's display is asleep, its window server keeps every picture that it takes of a window, until a display wakes up:
// https://github.com/microsoft/playwright/issues/43066. Playwright films WebKit that way. At about 38,000 of them it gives up.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

/** Far more than a Mac has otherwise, and far less than what's too many. */
export const MOST_SURFACES = 10_000;

export interface Display {
  readonly isAsleep: boolean;
  /** In seconds, since somebody last touched the mouse or the keyboard. */
  readonly untouchedFor: number;
}

/** What the check needs of a Mac. */
export interface Mac {
  /** How many pictures there are. `undefined` if this Mac doesn't say. */
  countSurfaces(): Promise<number | undefined>;
  /** `undefined` if this Mac doesn't say. */
  display(): Promise<Display | undefined>;
  /** Takes a few seconds, in which the window server lets go of them. */
  wakeDisplay(): Promise<void>;
  sleepDisplay(): Promise<void>;
}

/** Makes room if there are too many. Throws if that doesn't help, because it's better to stop the tests than to log somebody out. */
export async function makeRoom(mac: Mac): Promise<void> {
  const isFull = async () => ((await mac.countSurfaces()) ?? 0) > MOST_SURFACES;
  if (!(await isFull())) return;
  const before = await mac.display();
  await mac.wakeDisplay();
  const after = await mac.display();
  // It goes back to sleep, unless somebody came to the Mac meanwhile, who would sit in front of a black display.
  if (before?.isAsleep && after && after.untouchedFor >= before.untouchedFor) await mac.sleepDisplay();
  if (await isFull()) {
    throw new Error(
      `The Mac's window server has over ${MOST_SURFACES} pictures, also after waking the display. More could crash it.`,
    );
  }
}

const run = promisify(execFile);
const DISPLAY = `
  ObjC.import("CoreGraphics");
  const [fromHardware, anyInput] = [1, 0xffffffff];
  JSON.stringify({
    isAsleep: Boolean($.CGDisplayIsAsleep($.CGMainDisplayID())),
    untouchedFor: $.CGEventSourceSecondsSinceLastEventType(fromHardware, anyInput),
  });`;

const thisMac: Mac = {
  async countSurfaces() {
    try {
      const { stdout } = await run("ioclasscount", ["IOSurface"]);
      const count = /IOSurface = (\d+)/.exec(stdout)?.[1];
      return count === undefined ? undefined : Number(count);
    } catch {
      return undefined;
    }
  },
  async display() {
    try {
      const { stdout } = await run("osascript", ["-l", "JavaScript", "-e", DISPLAY]);
      return JSON.parse(stdout) as Display;
    } catch {
      return undefined;
    }
  },
  async wakeDisplay() {
    await run("caffeinate", ["-u", "-t", "3"]);
  },
  async sleepDisplay() {
    await run("pmset", ["displaysleepnow"]);
  },
};

/** Nothing at all on another system, such as Linux on CI: only a Mac has this window server. */
export const protectWindowServer = async (): Promise<void> => {
  if (process.platform === "darwin") await makeRoom(thisMac);
};
