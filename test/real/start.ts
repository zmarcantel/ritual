// Runs once, before the tests against a real Decaid: starts it, and installs the built skin in it. What it returns runs
// after them.

import { once } from "node:events";
import { readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { installApp, startApp } from "../../scripts/decaid/app.ts";
import type { DecaidLock } from "../../scripts/decaid/sync.ts";
import { ask, request, shotIds } from "./decaid.ts";

const root = join(import.meta.dirname, "../..");
const log = join(root, "build/decaid.log");
const readJson = async (path: string) => JSON.parse(await readFile(join(root, path), "utf8"));

interface Settings {
  readonly gatewayMode: string;
  readonly defaultSkinId: string;
  readonly simulatedDevices: readonly string[];
  readonly preferredMachineId: string | null;
  readonly preferredScaleId: string | null;
}

export default async function start(): Promise<() => Promise<void>> {
  const lock: DecaidLock = await readJson("decaid.lock.json");
  const { version } = await readJson("package.json");
  await rm(log, { force: true });
  const executable = await installApp(lock, join(root, ".decaid"));

  let decaid = await startApp(executable, log);
  try {
    // On a Mac this can be the Decaid that you use yourself, so what's there is kept, and put back.
    const { gatewayMode, defaultSkinId, simulatedDevices, preferredMachineId, preferredScaleId } = await ask<Settings>(
      "GET",
      "/settings",
    );
    const before: Settings = { gatewayMode, defaultSkinId, simulatedDevices, preferredMachineId, preferredScaleId };
    const workflowBefore = await ask<object>("GET", "/workflow");
    const shotsBefore = new Set(await shotIds());
    await removeSkin();

    // Without any devices, which takes a restart if there were some, and as Decaid is when it's new.
    const clean = { gatewayMode: "disabled", simulatedDevices: [], preferredMachineId: null, preferredScaleId: null };
    await ask("POST", "/settings", clean);
    await decaid.stop();
    decaid = await startApp(executable, log);

    await installSkin(join(root, `build/ritual-v${version}.zip`));
    await ask("PUT", "/webui/skins/default", { skinId: "ritual" });
    await ask("POST", "/webui/server/stop");
    await ask("POST", "/webui/server/start");
    const { port } = await ask<{ port: number }>("GET", "/webui/server/status");
    process.env.SKIN_URL = `http://localhost:${port}`;

    return async () => {
      try {
        for (const id of await shotIds()) if (!shotsBefore.has(id)) await ask("DELETE", `/shots/${id}`);
        await ask("PUT", "/workflow", workflowBefore);
        await ask("POST", "/settings", before);
        await removeSkin();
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

/** The way Decaid installs a zip: it downloads it, so it has to be served for a moment. */
async function installSkin(zip: string): Promise<void> {
  const content = await readFile(zip);
  const server = createServer((_, response) => response.end(content));
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  try {
    await ask("POST", "/webui/skins/install/url", { url: `http://127.0.0.1:${port}/ritual.zip` });
  } finally {
    server.close();
  }
}
