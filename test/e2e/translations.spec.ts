// The build turns modern CSS into what the oldest tablets understand. This shows that what comes out does the same there, for
// everything that stylelint.config.ts allows because it's translated.

import type { Page } from "@playwright/test";
import { build, type Plugin } from "vite";
import { OLDEST_BROWSERS } from "../../scripts/oldest-browsers.ts";
import { expect, test } from "./fixtures.ts";

interface Translation {
  readonly css: string;
  /** A property of the `<b>` in `PAGE`, and what it has to be. */
  readonly property: string;
  readonly value: string;
  /** What it is in a newer browser, where the original comes after the translation and wins. */
  readonly todaysValue?: string;
}

const PAGE = `<p class="parent"><b>text</b></p>`;

const TRANSLATIONS: Readonly<Record<string, Translation>> = {
  "nested rules": { css: ".parent { & b { width: 7px } }", property: "width", value: "7px" },
  "nested rules without an &": { css: ".parent { b { width: 7px } }", property: "width", value: "7px" },
  "mixed colors": {
    css: "b { color: color-mix(in srgb, #000 50%, #fff) }",
    property: "color",
    value: "rgb(128, 128, 128)",
  },
  "oklch colors": {
    css: "b { background: oklch(100% 0 0) }",
    property: "background-color",
    value: "rgb(255, 255, 255)",
    todaysValue: "lab(100 0 0)",
  },
  masks: {
    css: "b { mask-image: linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255)) }",
    property: "-webkit-mask-image",
    value: "linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))",
  },
  "ranges in media queries": { css: "@media (width >= 600px) { b { width: 7px } }", property: "width", value: "7px" },
};

for (const [name, { css, property, value, todaysValue = value }] of Object.entries(TRANSLATIONS)) {
  test(`${name} work once they're built`, async ({ page, isOld }) => {
    expect(await styleWith(page, await translate(css), property)).toBe(isOld ? value : todaysValue);
    // Otherwise the test above would say nothing about the build. Once this fails, it's no longer needed to translate it.
    if (isOld) expect(await styleWith(page, css, property)).not.toBe(value);
  });
}

test("what's in @supports is an extra, and the rest works without it", async ({ page, isOld }) => {
  const css = "b { width: 7px } @supports (translate: 1px) { b { width: 9px } }";
  expect(await styleWith(page, await translate(css), "width")).toBe(isOld ? "7px" : "9px");
});

/** The computed style of the `<b>`, on a page that has only this CSS. */
async function styleWith(page: Page, css: string, property: string): Promise<string> {
  await page.setContent(`<style>b { display: block } ${css}</style>${PAGE}`);
  return page.evaluate((name) => getComputedStyle(document.querySelector("b")!).getPropertyValue(name), property);
}

/** What the skin's build makes of it. */
async function translate(css: string): Promise<string> {
  const entry = "virtual:made-up.css";
  const source: Plugin = {
    name: "made-up-css",
    resolveId: (id) => (id === entry ? id : null),
    load: (id) => (id === entry ? css : null),
  };
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [source],
    build: { write: false, target: OLDEST_BROWSERS, rollupOptions: { input: entry } },
  });
  const outputs = [result].flat().flatMap((one) => ("output" in one ? one.output : []));
  const built = outputs.find((file) => file.type === "asset" && file.fileName.endsWith(".css"));
  if (built?.type !== "asset") throw new Error("The build made no CSS.");
  return built.source.toString();
}
