import { basename } from "node:path";
import { get, REPOSITORY, sha256, type Computer, type DecaidLock } from "./sync.ts";

/** What GitHub says about a release, as far as we need it. */
export interface Release {
  readonly tag_name: string;
  readonly draft: boolean;
  readonly assets: readonly { readonly name: string; readonly browser_download_url: string }[];
}

/** The newest release that `track` follows, if it's newer than the one that's pinned. */
export function newerRelease(releases: readonly Release[], { track, tag }: DecaidLock): Release | undefined {
  const pinned = toVersion(tag);
  if (!pinned) throw new Error(`decaid.lock.json pins ${tag}, which doesn't look like a release.`);
  return releases
    .flatMap((release) => {
      const version = toVersion(release.tag_name);
      // By its name, not by GitHub's mark for a pre-release, which someone can forget.
      const isFollowed = version && !release.draft && (track === "beta" || version.beta === undefined);
      return isFollowed && compare(version, pinned) > 0 ? [{ release, version }] : [];
    })
    .toSorted((a, b) => compare(b.version, a.version))[0]?.release;
}

interface Version {
  readonly numbers: readonly number[];
  /** `undefined` for a stable release, which comes after its betas. */
  readonly beta: number | undefined;
}

function toVersion(tag: string): Version | undefined {
  const [, major, minor, patch, beta] = /^v(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(tag) ?? [];
  if (major === undefined) return undefined;
  return { numbers: [major, minor, patch].map(Number), beta: beta === undefined ? undefined : Number(beta) };
}

function compare(a: Version, b: Version): number {
  const parts = ({ numbers, beta = Infinity }: Version) => [...numbers, beta];
  const [left, right] = [parts(a), parts(b)];
  const index = left.findIndex((part, at) => part !== right[at]);
  return index === -1 ? 0 : left[index]! > right[index]! ? 1 : -1;
}

/** A lock that pins the release instead, and the specs that it pins, by their path. */
export async function pin(release: Release, lock: DecaidLock, download = fetch) {
  const { tag_name: tag } = release;
  const text = async (url: string) => new TextDecoder().decode(await get(url, download));

  const { sha: commit } = JSON.parse(await text(`https://api.github.com/repos/${REPOSITORY}/commits/${tag}`)) as {
    sha: string;
  };
  const specs = new Map<string, string>();
  for (const path of Object.keys(lock.specs)) {
    specs.set(path, await text(`https://raw.githubusercontent.com/${REPOSITORY}/${commit}/${path}`));
  }

  const sumsName = `decaid-${tag}-SHA256SUMS.txt`;
  const sums = release.assets.find(({ name }) => name === sumsName);
  if (!sums) throw new Error(`Decaid ${tag} has no ${sumsName}.`);
  const hashes = new Map(
    (await text(sums.browser_download_url))
      .trim()
      .split("\n")
      .map((line): [string, string] => {
        const [hash = "", name = ""] = line.trim().split(/\s+\*?/);
        return [basename(name), hash];
      }),
  );
  const apps = Object.fromEntries(
    Object.entries(lock.apps).map(([computer, { name }]) => {
      const next = name.replace(lock.tag, tag);
      const hash = hashes.get(next);
      if (!hash) throw new Error(`${sumsName} has nothing for ${next}. Is it called something else now?`);
      return [computer, { name: next, sha256: hash }];
    }),
  ) as Record<Computer, { name: string; sha256: string }>;

  const specHashes = Object.fromEntries([...specs].map(([path, content]) => [path, sha256(content)]));
  const next: DecaidLock = { track: lock.track, tag, commit, specs: specHashes, apps };
  return { lock: next, specs };
}
