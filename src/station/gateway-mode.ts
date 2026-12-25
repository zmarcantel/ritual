import type { ReaSettingsGatewayMode } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import { isOneOf } from "./one-of.ts";

/** How much Decaid leaves to a skin. `unknown` is one that we don't know, from a newer Decaid. */
export type GatewayMode = ReaSettingsGatewayMode | "unknown";

const MODES: Readonly<Record<ReaSettingsGatewayMode, true>> = { disabled: true, full: true, tracking: true };

/** Asks Decaid for its mode. `undefined` means that it didn't say. */
export async function askGatewayMode(transport: Transport): Promise<GatewayMode | undefined> {
  const answer = await transport.request("GET /api/v1/settings");
  const mode: unknown = answer.type === "ok" ? answer.body?.gatewayMode : undefined;
  if (typeof mode !== "string") return undefined;
  return isOneOf(MODES, mode) ? mode : "unknown";
}
