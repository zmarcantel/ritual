// The colors in the app are those of the design guide, which measured them on the prototype.

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import measured from "../../guide/src/design/measured.json";

const css = readFileSync(`${import.meta.dirname}/tokens.css`, "utf8");
/** The guide has these by the names that the prototype gave them. */
const RENAMED: Readonly<Record<string, string>> = { p: "pressure", f: "flow", w: "weight" };

/** The custom properties in the rule with this selector. */
function tokensIn(selector: string): Map<string, string> {
  const rule = css.split(`${selector} {`)[1]?.split("\n}")[0] ?? "";
  return new Map([...rule.matchAll(/--([\w-]+): ([^;]+);/g)].map(([, name, value]) => [name!, value!]));
}
/** #fff and #ffffff are one color. */
const long = (color: string | undefined) => (color?.length === 4 ? color.replace(/[^#]/g, "$&$&") : color);

const dark = tokensIn(":root");
const light = new Map([...dark, ...tokensIn(':root[data-theme="light"]')]);

test.for([
  ["dark", dark],
  ["light", light],
] as const)("the %s colors are the design's", ([theme, tokens]) => {
  const design = Object.entries(measured.colors[theme]).map(([name, color]) => [RENAMED[name] ?? name, long(color)]);
  expect(design.length).toBeGreaterThan(15);
  expect(design.map(([name]) => [name, long(tokens.get(name!))])).toEqual(design);
});

test("nothing moves for longer than 0.3s, and nothing moves at all with reduced motion", () => {
  expect([dark.get("quick"), dark.get("slow")]).toEqual(["0.2s", "0.3s"]);
  const reduced = css.split("(prefers-reduced-motion: reduce)")[1];
  expect(reduced).toMatch(/--quick: 0s;\s+--slow: 0s;/);
});
