import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import type { DeviceId } from "./devices.ts";

export type ReconnectResult =
  | CommandResult
  /** Decaid looked for it, and it isn't there: it's off, its battery is empty, or it's too far away. */
  | { readonly type: "notFound" };

/**
 * How long Decaid can take to search, and then to connect. Over Bluetooth, each takes up to 20 seconds. Right after the
 * machine wakes up, it waits before it searches, because it's already looking for the scale.
 */
export const RECONNECT_LIMIT_MS = 45_000;

/** Decaid can only connect to what it sees now, so it has to look first. It still has to be seen that it's connected. */
export async function reconnect(transport: Transport, id: DeviceId): Promise<ReconnectResult> {
  const limitMs = RECONNECT_LIMIT_MS;
  const search = await transport.request("POST /api/v1/devices/scan", { query: { connect: false }, limitMs });
  const problem = whyNot(search);
  if (problem) return problem;
  const found: unknown = search.type === "ok" ? search.body : undefined;
  if (!Array.isArray(found)) return { type: "unconfirmed" };
  const device = (found as readonly Partial<Record<string, unknown>>[]).find((each) => each.id === id);
  // It came back by itself meanwhile.
  if (device?.state === "connected") return { type: "done" };
  if (!device?.available) return { type: "notFound" };

  const answer = await transport.request("PUT /api/v1/devices/connect", { body: { deviceId: id }, limitMs });
  // It was there a moment ago.
  if (answer.type === "refused" && answer.status === 404) return { type: "notFound" };
  return whyNot(answer) ?? { type: "done" };
}
