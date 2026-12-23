// Downloads the Decaid API specs that decaid.lock.json pins into .decaid/. npm runs this before anything that needs them.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { syncSpecs, type DecaidLock } from "./decaid/sync.ts";

const root = join(import.meta.dirname, "..");
const lock: DecaidLock = JSON.parse(await readFile(join(root, "decaid.lock.json"), "utf8"));

try {
  const downloaded = await syncSpecs(lock, join(root, ".decaid"));
  if (downloaded.length > 0) console.log(`Decaid ${lock.tag}: downloaded ${downloaded.join(", ")}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
