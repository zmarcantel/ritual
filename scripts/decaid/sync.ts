import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

export const REPOSITORY = "decentespresso/decaid";

/** The computers that a real Decaid can be tested on, by Node's names for them. */
export type Computer = "linux-x64" | "darwin-arm64";
/** What Decaid is pinned for. The Android app has every processor in one file. */
export type Platform = Computer | "android";

/** What decaid.lock.json holds. The developer guide's page on Decaid's API describes each field. */
export interface DecaidLock {
  track: "stable" | "beta";
  tag: string;
  commit: string;
  /** The sha256 of each spec, by its path in Decaid's repository. */
  specs: Record<string, string>;
  /** The app itself, for the tests against a real Decaid. */
  apps: Record<Platform, { name: string; sha256: string }>;
}

/**
 * Makes `directory` hold the specs that `lock` pins, and returns the names of those it had to download.
 *
 * A spec that's already there and matches isn't downloaded again, so this is quick, and works offline, once it has run.
 */
export async function syncSpecs(lock: DecaidLock, directory: string, download = fetch): Promise<string[]> {
  const downloaded: string[] = [];
  for (const [path, expected] of Object.entries(lock.specs)) {
    // By commit rather than tag, because a tag can be moved.
    const url = `https://raw.githubusercontent.com/${REPOSITORY}/${lock.commit}/${path}`;
    const file = { url, name: basename(path), sha256: expected };
    if (await fetchPinned(file, pinnedBy(lock), directory, download)) downloaded.push(file.name);
  }
  return downloaded;
}

/** Makes `directory` hold the app that `lock` pins for a platform, and returns where it is. */
export async function syncApp(lock: DecaidLock, platform: Platform, directory: string, download = fetch) {
  const { name, sha256 } = lock.apps[platform];
  const url = `https://github.com/${REPOSITORY}/releases/download/${lock.tag}/${name}`;
  await fetchPinned({ url, name, sha256 }, pinnedBy(lock), directory, download);
  return join(directory, name);
}

const pinnedBy = ({ tag }: DecaidLock) => `decaid.lock.json, for Decaid ${tag}`;

/** Whether it had to be downloaded. Whatever isn't the file that's pinned is never written. */
export async function fetchPinned(
  file: { url: string; name: string; sha256: string },
  pinnedIn: string,
  directory: string,
  download = fetch,
): Promise<boolean> {
  const target = join(directory, file.name);
  if ((await hashOf(target)) === file.sha256) return false;

  const content = await get(file.url, download);
  const actual = sha256(content);
  if (actual !== file.sha256) {
    throw new Error(
      `${file.name} isn't the file that's pinned in ${pinnedIn}.\n` +
        `  expected sha256 ${file.sha256}\n  but got         ${actual}\n  from ${file.url}`,
    );
  }

  // Written under another name first, so that stopping halfway, or two syncs at once, can't leave half a file.
  await mkdir(directory, { recursive: true });
  const partial = `${target}.${process.pid}.partial`;
  await writeFile(partial, content);
  await rename(partial, target);
  return true;
}

export async function get(url: string, download: typeof fetch): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await download(url);
  } catch (cause) {
    throw new Error(`Couldn't download ${url}. The first sync needs an internet connection.`, { cause });
  }
  if (!response.ok) throw new Error(`Couldn't download ${url}: ${response.status} ${response.statusText}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The file's sha256, or undefined if there's no such file. */
async function hashOf(path: string): Promise<string | undefined> {
  try {
    return sha256(await readFile(path));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

export function sha256(content: Uint8Array | string): string {
  return createHash("sha256").update(content).digest("hex");
}
