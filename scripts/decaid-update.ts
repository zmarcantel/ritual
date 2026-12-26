// Looks for a newer Decaid, and pins it in decaid.lock.json. The nightly workflow runs this with `--pull-request`, which also
// keeps a pull request for it. Without that, it only changes files here.

import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs, promisify } from "node:util";
import { parse } from "yaml";
import * as known from "../test/mock/faults/deviations.ts";
import { checklist, dueChecks } from "../test/mock/faults/recheck.ts";
import { describeApiChanges, type Specs } from "./decaid/api-changes.ts";
import { propose, type Run, type Update } from "./decaid/propose.ts";
import { newerRelease, pin, type Release } from "./decaid/release.ts";
import { get, REPOSITORY, syncSpecs, type DecaidLock } from "./decaid/sync.ts";

const { values } = parseArgs({
  options: {
    "pull-request": { type: "boolean", default: false },
    /** Another track than the lock's, to try this out: `--track beta`. */
    track: { type: "string" },
  },
});
const root = join(import.meta.dirname, "..");
const lockFile = join(root, "decaid.lock.json");

/** GitHub answers far more questions for someone it knows. The token goes to nobody else. */
const download: typeof fetch = (url, options) => {
  const { GH_TOKEN: token } = process.env;
  const isForGitHub = new URL(url instanceof Request ? url.url : url).origin === "https://api.github.com";
  return fetch(url, token && isForGitHub ? { ...options, headers: { authorization: `Bearer ${token}` } } : options);
};

async function findUpdate(): Promise<Update | undefined> {
  const pinned: DecaidLock = JSON.parse(await readFile(lockFile, "utf8"));
  const { track = pinned.track } = values;
  if (track !== "stable" && track !== "beta") throw new Error(`There's no track "${track}".`);

  const listed = await get(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=50`, download);
  const release = newerRelease(JSON.parse(new TextDecoder().decode(listed)) as Release[], { ...pinned, track });
  if (!release) return undefined;

  // Before the lock is changed, so that these are the old ones.
  await syncSpecs(pinned, join(root, ".decaid"));
  const old = await Promise.all(
    ["rest_v1.yml", "websocket_v1.yml"].map((name) => readFile(join(root, ".decaid", name), "utf8")),
  );
  const { lock, specs } = await pin(release, pinned, download);
  const isUsed = await usedByRitual();
  const changes = describeApiChanges(toSpecs(old), toSpecs([...specs.values()]), isUsed);

  await writeFile(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
  const description = join(root, "build/decaid-update.md");
  await mkdir(join(root, "build"), { recursive: true });
  await writeFile(description, describe(pinned, lock, changes));
  return { tag: lock.tag, description };
}

const toSpecs = ([rest = "", websocket = ""]: readonly string[]): Specs => ({
  rest: parse(rest),
  websocket: parse(websocket),
});

/** Ritual names each route and channel in full, because their types are checked. */
async function usedByRitual(): Promise<(name: string) => boolean> {
  const source = join(root, "src");
  const files = (await readdir(source, { recursive: true })).filter((name) => /(?<!\.test)\.tsx?$/.test(name));
  const code = (await Promise.all(files.map((name) => readFile(join(source, name), "utf8")))).join("\n");
  return (name) => code.includes(`"${name}"`);
}

function describe(pinned: DecaidLock, lock: DecaidLock, changes: string): string {
  const { DEVIATIONS: _, ...deviations } = known;
  return [
    `Moves Ritual from Decaid ${pinned.tag} to [${lock.tag}](https://github.com/${REPOSITORY}/releases/tag/${lock.tag}). A nightly job keeps this up to date until it's merged. It stops when someone else commits to this branch.`,
    `[Everything that changed in Decaid](https://github.com/${REPOSITORY}/compare/${pinned.tag}...${lock.tag})`,
    "## Changes to the API",
    changes,
    "## By hand",
    "- [ ] Look for new sensors in Decaid's source. Neither the types nor the tests can show them.",
    checklist(dueChecks(deviations, lock.tag), lock),
    "",
  ].join("\n\n");
}

const run: Run = async (program, ...parameters) => {
  const { stdout } = await promisify(execFile)(program, parameters, { cwd: root });
  return stdout.trim();
};

const update = await findUpdate();
console.log(
  update ? `Decaid ${update.tag} is newer. What changed is in ${update.description}` : "There's no newer Decaid.",
);
if (values["pull-request"]) console.log(`The pull request: ${await propose(run, update)}.`);
