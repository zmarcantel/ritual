// Runs once, before the recipe tests on a real Decaid: starts it with DYE2 on. What it returns runs after them.

import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { installApp, startApp } from "../../scripts/decaid/app.ts";
import type { DecaidLock } from "../../scripts/decaid/sync.ts";
import { ask, connectSimulatedDevices, request } from "../real/decaid.ts";
import { DYE2, plugin } from "./dye2.ts";

const root = join(import.meta.dirname, "../..");
const log = join(root, "build/decaid-recipes.log");
const STORE = `/store/${DYE2}`;

export default async function start(): Promise<() => Promise<void>> {
  const lock = JSON.parse(await readFile(join(root, "decaid.lock.json"), "utf8")) as DecaidLock;
  await mkdir(join(root, "build"), { recursive: true });
  await rm(log, { force: true });
  const executable = await installApp(lock, join(root, ".decaid"));
  const begun = performance.now();
  const decaid = await startApp(executable, log, { isOffline: true });
  try {
    // On a Mac this can be the Decaid that you use yourself, so what's there is kept, and put back.
    const { status, body } = await request("GET", `${STORE}?full=1`);
    if (status !== 200) throw new Error(`Decaid didn't give DYE2's store: ${status}`);
    const { recipes } = body as { recipes?: object };
    const workflow = await ask<object>("GET", "/workflow");
    const { simulatedDevices, preferredMachineId, preferredScaleId } = await ask<Record<string, unknown>>(
      "GET",
      "/settings",
    );
    const { version, autoLoad } = await plugin();
    // Decaid doesn't take a recipe's steam without a machine.
    await connectSimulatedDevices();
    await ask("POST", `/plugins/${DYE2}/enable`);
    console.log(`Decaid ${lock.tag} with DYE2 ${version} was ready in ${Math.round(performance.now() - begun)}ms.`);
    return async () => {
      try {
        if (recipes) await ask("POST", `${STORE}/recipes`, recipes);
        else await request("DELETE", `${STORE}/recipes`);
        await ask("PUT", "/workflow", workflow);
        await ask("POST", "/settings", { simulatedDevices, preferredMachineId, preferredScaleId });
        await ask("POST", `/plugins/${DYE2}/${autoLoad ? "enable" : "disable"}`);
      } finally {
        await decaid.stop();
      }
    };
  } catch (error) {
    await decaid.stop();
    throw error;
  }
}
