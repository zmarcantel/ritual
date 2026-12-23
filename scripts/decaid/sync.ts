import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const REPOSITORY = "decentespresso/decaid";

/** What decaid.lock.json holds. The developer guide's page on Decaid's API describes each field. */
export interface DecaidLock {
  track: "stable" | "beta";
  tag: string;
  commit: string;
  /** The sha256 of each spec, by its path in Decaid's repository. */
  specs: Record<string, string>;
  appImage: { name: string; sha256: string };
}

/**
 * Makes `directory` hold the specs that `lock` pins, and returns the names of those it had to download.
 *
 * A spec that's already there and matches isn't downloaded again, so this is quick, and works offline, once it has run.
 */
export async function syncSpecs(lock: DecaidLock, directory: string, download = fetch): Promise<string[]> {
  const downloaded: string[] = [];
  for (const [path, expected] of Object.entries(lock.specs)) {
    const target = join(directory, basename(path));
    if ((await hashOf(target)) === expected) continue;

    // By commit rather than tag, because a tag can be moved.
    const url = `https://raw.githubusercontent.com/${REPOSITORY}/${lock.commit}/${path}`;
    const content = await get(url, download);
    const actual = sha256(content);
    if (actual !== expected) {
      throw new Error(
        `${path} from Decaid ${lock.tag} isn't the file that decaid.lock.json pins.\n` +
          `  expected sha256 ${expected}\n  but got         ${actual}\n  from ${url}`,
      );
    }

    // Written under another name first, so that stopping halfway, or two syncs at once, can't leave half a file.
    await mkdir(directory, { recursive: true });
    const partial = `${target}.${process.pid}.partial`;
    await writeFile(partial, content);
    await rename(partial, target);
    downloaded.push(basename(path));
  }
  return downloaded;
}

async function get(url: string, download: typeof fetch): Promise<Uint8Array> {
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

function sha256(content: Uint8Array): string {
  return createHash("sha256").update(content).digest("hex");
}
