/** When Decaid says that something was measured, in milliseconds. Without a time that we can read, it's now. */
export function timeOf(timestamp: string | undefined): number {
  const at = Date.parse(timestamp ?? "");
  return Number.isNaN(at) ? Date.now() : at;
}
