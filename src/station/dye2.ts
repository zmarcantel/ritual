// DYE2, a plugin that comes with Decaid. It's on unless somebody turned it off.

import type { Transport } from "../decaid/transport.ts";

const DYE2 = "dye2.reaplugin";

/**
 * Whether DYE2 takes each shot's dose out of its bag, as it does by itself. `undefined` if Decaid didn't say.
 *
 * It's asked each time, because somebody can turn it on or off in Decaid at any moment.
 */
export async function doesDye2Count(transport: Transport): Promise<boolean | undefined> {
  const plugins = await transport.request("GET /api/v1/plugins");
  if (plugins.type !== "ok" || !Array.isArray(plugins.body)) return undefined;
  if (!plugins.body.some(({ id, loaded }) => id === DYE2 && loaded === true)) return false;
  const settings = await transport.request("GET /api/v1/plugins/{id}/settings", { params: { id: DYE2 } });
  if (settings.type !== "ok") return undefined;
  // It's left out until somebody changes it.
  return (settings.body as { decrementBatchWeight?: unknown } | undefined)?.decrementBatchWeight !== false;
}
