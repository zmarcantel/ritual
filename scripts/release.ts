// The parts of a release. CONTRIBUTING.md says when to run each.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notesOf, setVersion, tagRelease } from "./release/release.ts";

const root = join(import.meta.dirname, "..");
const [part, value] = process.argv.slice(2);
if (part === "version" && value) {
  await setVersion(root, value);
} else if (part === "tag" && value) {
  const tag = await tagRelease(root, await readFile(value, "utf8"));
  console.log(`${tag} is tagged here. To publish it: git push origin ${tag}`);
} else if (part === "notes" && value) {
  console.log(await notesOf(root, value));
} else {
  console.error("npm run release:version -- 0.2.0, or npm run release:tag -- notes.md");
  process.exitCode = 1;
}
