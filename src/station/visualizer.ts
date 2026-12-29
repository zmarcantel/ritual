// The plugin that uploads shots to visualizer.coffee. It comes with Decaid, and does it by itself. Ritual only looks whether it has.

import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import type { ShotId } from "./history.ts";

const PLUGIN = "visualizer.reaplugin";

export type UploadState = "uploading" | "uploaded" | "failed";
export interface Upload {
  readonly id: ShotId;
  readonly state: UploadState;
}

export interface Visualizer {
  /** Of the last shot. `undefined` if the plugin won't upload it. */
  readonly latest: Upload | undefined;
  /** Looks whether this shot arrives. `seconds` is how long the water ran. */
  follow(id: ShotId, seconds: number): Promise<void>;
}

export const LOOK_EVERY_MS = 2_000;
/** The plugin waits 5 seconds, and then tries three times. After this many looks, it has most likely given up. */
export const LOOKS_UNTIL_FAILED = 30;
/** It could still arrive on a slow network, so it's looked at now and then for another ten minutes. */
export const LOOK_LATER_EVERY_MS = 10_000;
const LOOKS_IN_ALL = LOOKS_UNTIL_FAILED + 60;

/** In seconds, what the plugin has when nobody changed it. */
const SHORTEST = 5;
/** The plugin measures a shot a little differently. One that's this close may be too short for it, and then nothing has failed. */
const MARGIN = 1;

/**
 * The plugin says that it has uploaded something, but Decaid doesn't pass that on to skins, and nobody hears why an upload failed.
 * So this asks which shot was the last to arrive.
 */
export function createVisualizer(transport: Transport): Visualizer & { close(): void } {
  const [latest, setLatest] = createSignal<Upload>();
  let following = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop(): void {
    following++;
    clearTimeout(timer);
  }
  async function look(id: ShotId, mine: number, looks: number): Promise<void> {
    const last = await askLast(transport);
    if (mine !== following) return;
    if (last === id) return void setLatest({ id, state: "uploaded" });
    // Without an answer, nobody knows.
    const now = last === undefined ? looks : looks + 1;
    if (now === LOOKS_UNTIL_FAILED) setLatest({ id, state: "failed" });
    if (now >= LOOKS_IN_ALL) return;
    timer = setTimeout(() => void look(id, mine, now), now < LOOKS_UNTIL_FAILED ? LOOK_EVERY_MS : LOOK_LATER_EVERY_MS);
  }

  return {
    get latest() {
      return latest();
    },
    async follow(id, seconds) {
      stop();
      const mine = following;
      setLatest(undefined);
      const shortest = await askShortest(transport);
      if (mine !== following || shortest === undefined || seconds < shortest + MARGIN) return;
      setLatest({ id, state: "uploading" });
      await look(id, mine, 0);
    },
    close: stop,
  };
}

/** How long a shot has to be, in seconds, for the plugin to upload it. `undefined` if it doesn't upload any. */
async function askShortest(transport: Transport): Promise<number | undefined> {
  const plugins = await transport.request("GET /api/v1/plugins");
  if (plugins.type !== "ok" || !Array.isArray(plugins.body)) return undefined;
  if (!plugins.body.some(({ id, loaded }) => id === PLUGIN && loaded === true)) return undefined;
  const answer = await transport.request("GET /api/v1/plugins/{id}/settings", { params: { id: PLUGIN } });
  if (answer.type !== "ok") return undefined;
  const settings = (answer.body ?? {}) as Partial<Record<string, unknown>>;
  const { AutoUpload: isOn, Username: name, Password: password, LengthThreshold: shortest } = settings;
  // Decaid only says whether there's a password, and never what it is.
  const hasPassword = (password as { isSet?: unknown } | null | undefined)?.isSet === true;
  if (isOn === false || !name || !hasPassword) return undefined;
  return typeof shortest === "number" ? shortest : SHORTEST;
}

/** The last shot that arrived, or `null` if none has. `undefined` without an answer. */
async function askLast(transport: Transport): Promise<string | null | undefined> {
  const params = { id: PLUGIN, endpoint: "lastUpload" };
  const answer = await transport.request("GET /api/v1/plugins/{id}/{endpoint}", { params });
  if (answer.type !== "ok") return undefined;
  const { reaId } = (answer.body ?? {}) as { reaId?: unknown };
  return typeof reaId === "string" ? reaId : null;
}
