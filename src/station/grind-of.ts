import { textOf } from "./text-of.ts";

/**
 * How a grinder is set, as its dial says it: "29", and not "29.00", which is how some skins and plugins write it. It's only
 * written shorter, never rounded. Not every grinder is set by a number, so anything else stays as it is.
 */
export function grindOf(value: unknown): string | undefined {
  const text = textOf(value)?.trim();
  // A German keyboard has a comma.
  const [, whole, decimals] = /^(\d+)[.,](\d+)$/.exec(text ?? "") ?? [];
  if (whole === undefined || decimals === undefined) return text;
  const left = decimals.replace(/0+$/, "");
  return left === "" ? whole : `${whole}.${left}`;
}
