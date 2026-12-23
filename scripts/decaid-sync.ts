// Downloads the Decaid API specs that decaid.lock.json pins into .decaid/, and makes TypeScript types from them. npm runs
// this before anything that needs them.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { generateTypes } from "./decaid/generate.ts";
import { syncSpecs, type DecaidLock } from "./decaid/sync.ts";

const root = join(import.meta.dirname, "..");
const lock: DecaidLock = JSON.parse(await readFile(join(root, "decaid.lock.json"), "utf8"));

try {
  const directory = join(root, ".decaid");
  const downloaded = await syncSpecs(lock, directory);
  if (downloaded.length > 0) console.log(`Decaid ${lock.tag}: downloaded ${downloaded.join(", ")}`);
  if (await generateTypes(directory)) console.log(`Decaid ${lock.tag}: generated types`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
