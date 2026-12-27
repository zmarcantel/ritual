/** A text that has something in it, or `undefined`. Decaid sends an empty one for what it doesn't know. */
export const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;
