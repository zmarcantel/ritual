// Packages build/skin/ as the zip Decaid installs: build/ritual-v<version>.zip.
//
// Decaid wants index.html at the root of the zip, and takes the skin's id and version from the skin-manifest.json
// beside it. Vite copies that file there from src/public/.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

const root = join(import.meta.dirname, "..");
const skin = join(root, "build/skin");

const { version } = readJson(join(root, "package.json"));
const manifest = readJson(join(skin, "skin-manifest.json"));
if (manifest.version !== version) {
  throw new Error(`skin-manifest.json is version ${manifest.version}, but package.json is ${version}`);
}

const files: Record<string, Uint8Array> = { "LICENSE.txt": readFileSync(join(root, "LICENSE")) };
const paths = readdirSync(skin, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();
for (const path of paths) {
  // Zip paths use forward slashes on every system.
  files[relative(skin, path).split(sep).join("/")] = readFileSync(path);
}
if (!files["index.html"]) throw new Error("build/skin/ has no index.html: run `npm run build`");
if (!files["packages-LICENSE.md"]) throw new Error("build/skin/ has no licenses of the packages in it");

/** The earliest that a zip can say. With the time of the build, the same skin would be another zip each time. */
const ALWAYS = new Date(1980, 0, 1);

const output = join(root, "build", `ritual-v${version}.zip`);
writeFileSync(output, zipSync(files, { mtime: ALWAYS }));
console.log(`${relative(root, output)} (${Object.keys(files).length} files)`);

function readJson(path: string): { version?: string } {
  return JSON.parse(readFileSync(path, "utf8"));
}
