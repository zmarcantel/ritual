// Runs once, before the tests against a real Decaid: starts it, and installs the built skin in it. What it returns runs
// after them.

import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { installApp, startApp } from "../../scripts/decaid/app.ts";
import type { DecaidLock } from "../../scripts/decaid/sync.ts";
import { rememberBefore } from "./before.ts";
import {
  ask,
  forgetKept,
  kept,
  installSkin,
  keepOldPhoto,
  removeOldPhoto,
  request,
  shotIds,
  skinsAreThere,
} from "./decaid.ts";

const root = join(import.meta.dirname, "../..");
const log = join(root, "build/decaid.log");
const beforeFile = join(root, "build/decaid-before.json");
const readJson = async (path: string) => JSON.parse(await readFile(join(root, path), "utf8"));

interface Settings {
  readonly gatewayMode: string;
  readonly defaultSkinId: string;
  readonly simulatedDevices: readonly string[];
  readonly preferredMachineId: string | null;
  readonly preferredScaleId: string | null;
  readonly blockOnNoScale: boolean;
}

export default async function start(): Promise<() => Promise<void>> {
  const lock: DecaidLock = await readJson("decaid.lock.json");
  const { version } = await readJson("package.json");
  await rm(log, { force: true });
  const executable = await installApp(lock, join(root, ".decaid"));

  const decaid = await startApp(executable, log);
  try {
    await skinsAreThere();
    // On a Mac this can be the Decaid that you use yourself, so what's there is kept, and put back.
    await removeSkin();
    const remembered = await rememberBefore(
      beforeFile,
      async () => {
        const { gatewayMode, defaultSkinId, simulatedDevices, preferredMachineId, preferredScaleId, blockOnNoScale } =
          await ask<Settings>("GET", "/settings");
        const settings: Settings = {
          gatewayMode,
          defaultSkinId,
          simulatedDevices,
          preferredMachineId,
          preferredScaleId,
          blockOnNoScale,
        };
        return { settings, kept: await kept(), workflow: await ask<object>("GET", "/workflow") };
      },
      process.env.PUT_BACK,
    );
    const before = remembered.state;
    const shotsBefore = new Set(await shotIds());

    // Without any devices, which takes a restart if there were some, and as Decaid is when it's new.
    const clean = { gatewayMode: "disabled", simulatedDevices: [], preferredMachineId: null, preferredScaleId: null };
    await ask("POST", "/settings", clean);
    await keepOldPhoto();
    await decaid.restart();
    await skinsAreThere();

    await installSkin(join(root, `build/ritual-v${version}.zip`));
    await ask("POST", "/webui/server/stop");
    await ask("POST", "/webui/server/start");
    const { port } = await ask<{ port: number }>("GET", "/webui/server/status");
    process.env.SKIN_URL = `http://localhost:${port}`;

    return async () => {
      try {
        for (const id of await shotIds()) if (!shotsBefore.has(id)) await ask("DELETE", `/shots/${id}`);
        await ask("PUT", "/workflow", before.workflow);
        await ask("POST", "/settings", before.settings);
        await forgetKept();
        await removeOldPhoto();
        for (const [name, value] of Object.entries(before.kept)) await ask("POST", `/store/ritual/${name}`, value);
        await removeSkin();
        await remembered.forget();
      } finally {
        await decaid.stop();
      }
    };
  } catch (error) {
    await decaid.stop();
    throw error;
  }
}

/** Only one that came from here. Decaid would refuse to replace any other, and it could be the one that you use. */
async function removeSkin(): Promise<void> {
  const { status, body } = await request("GET", "/webui/skins/ritual");
  if (status === 404) return;
  const source = (body as { reaMetadata?: { sourceUrl?: string } }).reaMetadata?.sourceUrl;
  if (!source?.startsWith("http://127.0.0.1:")) {
    throw new Error("Ritual is already installed in this Decaid. Remove it there first, if that's all right.");
  }
  await ask("DELETE", "/webui/skins/ritual");
}
