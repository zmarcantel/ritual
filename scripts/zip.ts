// Packages dist/ as the zip Decaid installs: release/ritual-v<version>.zip.
//
// Decaid wants index.html at the root of the zip, and takes the skin's id and version from the skin-manifest.json
// beside it. Vite copies that file there from public/.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");

const { version } = readJson(join(root, "package.json"));
const manifest = readJson(join(dist, "skin-manifest.json"));
if (manifest.version !== version) {
  throw new Error(`skin-manifest.json is version ${manifest.version}, but package.json is ${version}`);
}

const files: Record<string, Uint8Array> = {};
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  // Zip paths use forward slashes on every system.
  files[relative(dist, path).split(sep).join("/")] = readFileSync(path);
}
if (!files["index.html"]) throw new Error("dist/ has no index.html: run `npm run build`");

const output = join(root, "release", `ritual-v${version}.zip`);
mkdirSync(join(root, "release"), { recursive: true });
writeFileSync(output, zipSync(files));
console.log(`${relative(root, output)} (${Object.keys(files).length} files)`);

function readJson(path: string): { version?: string } {
  return JSON.parse(readFileSync(path, "utf8"));
}
