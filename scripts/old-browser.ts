import { execFile } from "node:child_process";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { fetchPinned, type Computer } from "./decaid/sync.ts";

const run = promisify(execFile);

/** One of the builds that Chromium's own servers keep of every version. */
interface OldBrowser {
  /** Its folder on those servers. */
  readonly folder: string;
  readonly revision: number;
  readonly version: string;
  readonly zip: string;
  readonly sha256: string;
  /** What to run, inside the zip. */
  readonly executable: string;
}

/**
 * The oldest browser that Ritual has to run in, Chromium 91, as close as each computer can get. There's no 91 for a Mac with
 * Apple's own chip: 92 was the first. CI runs on Linux, so it always checks 91 itself.
 */
export const OLD_BROWSERS: Readonly<Record<Computer, OldBrowser>> = {
  "linux-x64": {
    folder: "Linux_x64",
    revision: 870763,
    version: "91.0.4472.0",
    zip: "chrome-linux.zip",
    sha256: "3a2ae26b7cc56018ea3435bbe22470a82c26340aac72330d6a87555bc3946ab1",
    executable: "chrome-linux/chrome",
  },
  "darwin-arm64": {
    folder: "Mac_Arm",
    revision: 882387,
    version: "92.0.4506.0",
    zip: "chrome-mac.zip",
    sha256: "f0f2d79c2dc6ae7957ee4ffff2b4ffc3dccdcfef7e3df0cedef12755167d9ef1",
    executable: "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
  },
};

/** The one for this computer, or `undefined` if there isn't one. */
export function oldBrowser(computer = `${process.platform}-${process.arch}`): OldBrowser | undefined {
  return Object.entries(OLD_BROWSERS).find(([name]) => name === computer)?.[1];
}

const unpackedIn = (browser: OldBrowser, directory: string) => join(directory, `${browser.revision}`);

/** Where `installOldBrowser` puts what to run. */
export const executableOf = (browser: OldBrowser, directory: string) =>
  join(unpackedIn(browser, directory), browser.executable);

/** Downloads it if it isn't there yet, and unpacks it. */
export async function installOldBrowser(browser: OldBrowser, directory: string): Promise<void> {
  const { folder, revision, zip, sha256 } = browser;
  const url = `https://storage.googleapis.com/chromium-browser-snapshots/${folder}/${revision}/${zip}`;
  await fetchPinned({ url, name: zip, sha256 }, "scripts/old-browser.ts", directory);

  // Unpacked again each time, so that it's always the one whose hash was checked.
  const unpacked = unpackedIn(browser, directory);
  const partial = `${unpacked}.partial`;
  await rm(partial, { recursive: true, force: true });
  await mkdir(partial, { recursive: true });
  await (process.platform === "darwin"
    ? run("ditto", ["-x", "-k", join(directory, zip), partial])
    : run("unzip", ["-q", join(directory, zip), "-d", partial]));
  await rm(unpacked, { recursive: true, force: true });
  await rename(partial, unpacked);
}
