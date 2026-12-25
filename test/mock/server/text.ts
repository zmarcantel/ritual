import type { RawData } from "ws";

/** What a WebSocket message says. ws gives a Buffer unless it's asked for something else, which we never do. */
export function toText(data: RawData): string {
  if (!Buffer.isBuffer(data)) throw new TypeError("Expected a Buffer.");
  return data.toString();
}
