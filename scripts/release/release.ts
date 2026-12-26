import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

/** The files that say which version this is, and how often each does, before anything that only looks like it. */
const FILES = { "package.json": 1, "package-lock.json": 2, "src/public/skin-manifest.json": 1 } as const;
const VERSION = /^\d+\.\d+\.\d+$/;

/** Sets the version everywhere. Only the versions change, so that the rest of each file stays as it's written. */
export async function setVersion(root: string, version: string): Promise<void> {
  if (!VERSION.test(version)) throw new Error(`"${version}" isn't a version, such as 0.2.0.`);
  for (const [name, count] of Object.entries(FILES)) {
    const path = join(root, name);
    let left: number = count;
    const text = (await readFile(path, "utf8")).replace(/("version": ")[^"]*"/g, (match, start: string) =>
      left-- > 0 ? `${start}${version}"` : match,
    );
    if (left > 0) throw new Error(`${name} doesn't say its version.`);
    await writeFile(path, text);
  }
}

/** Tags what's committed as the version that package.json says, with the notes as the tag's message. It pushes nothing. */
export async function tagRelease(root: string, notes: string): Promise<string> {
  if (notes.trim() === "") throw new Error("A release needs notes.");
  if ((await git(root, "status", "--porcelain", "--untracked-files=no")) !== "") {
    throw new Error("There are changes that aren't committed, and the tag would leave them out.");
  }
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { version: string };
  const tag = `v${version}`;
  // Git takes a line that starts with # for a comment, and headings do, unless it's told to clean up only spaces.
  await git(root, "tag", "--annotate", tag, "--cleanup=whitespace", "--message", `${titleOf(tag)}\n\n${notes}`);
  return tag;
}

/** The notes of a release. Fails if its tag has none, or isn't for the version that package.json says. */
export async function notesOf(root: string, tag: string): Promise<string> {
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { version: string };
  if (tag !== `v${version}`) throw new Error(`The tag is ${tag}, but package.json says ${version}.`);
  const field = (name: string) => git(root, "for-each-ref", `refs/tags/${tag}`, `--format=%(${name})`);
  const isMade = (await field("objecttype")) === "tag" && (await field("contents:subject")) === titleOf(tag);
  const notes = isMade ? await field("contents:body") : "";
  if (notes === "") throw new Error(`${tag} has no notes. Make the tag with: npm run release:tag -- notes.md`);
  return notes;
}

const titleOf = (tag: string) => `Ritual ${tag.slice(1)}`;

async function git(root: string, ...parameters: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)("git", parameters, { cwd: root });
  return stdout.trim();
}
