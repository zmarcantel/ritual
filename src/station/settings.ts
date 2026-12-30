import type { ReaSettingsGatewayMode } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import { isOneOf } from "./one-of.ts";
import { toBattery, toOptions, type Options, type TabletBattery } from "./options.ts";

/** How much Decaid leaves to a skin. `unknown` is one that we don't know, from a newer Decaid. */
export type GatewayMode = ReaSettingsGatewayMode | "unknown";

/** Those of Decaid's settings that Ritual goes by. */
export interface Settings {
  readonly gatewayMode: GatewayMode;
  /** Whether Decaid refuses a shot without a scale. `undefined` if it doesn't say. */
  readonly needsScale: boolean | undefined;
  readonly options: Partial<Options>;
  readonly battery: TabletBattery | undefined;
}

const MODES: Readonly<Record<ReaSettingsGatewayMode, true>> = { disabled: true, full: true, tracking: true };

/** Asks Decaid for its settings. `undefined` means that it didn't say. */
export async function askSettings(transport: Transport): Promise<Settings | undefined> {
  const answer = await transport.request("GET /api/v1/settings");
  const body = answer.type === "ok" ? answer.body : undefined;
  const mode: unknown = body?.gatewayMode;
  if (!body || typeof mode !== "string") return undefined;
  const needsScale: unknown = body.blockOnNoScale;
  return {
    gatewayMode: isOneOf(MODES, mode) ? mode : "unknown",
    needsScale: typeof needsScale === "boolean" ? needsScale : undefined,
    options: toOptions(body),
    battery: toBattery(body),
  };
}
