// A class in a CSS module is only text to TypeScript, so a typing mistake in one would go unnoticed.

import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const files = globSync("**/*.module.css", { cwd: import.meta.dirname });

test.for(files)("%s has the classes that its component uses, and no others", (file) => {
  const path = join(import.meta.dirname, file);
  const css = readFileSync(path, "utf8").replace(/\/\*.*?\*\//gs, "");
  const component = readFileSync(path.replace(".module.css", ".tsx"), "utf8");
  // Only selectors: what's before a brace.
  const selectors = [...css.matchAll(/([^{};]+)\{/g)].map(([, selector]) => selector!).join();
  const defined = new Set([...selectors.matchAll(/\.([a-z][\w-]*)/gi)].map(([, name]) => name));
  const used = new Set([...component.matchAll(/styles\.(\w+)/g)].map(([, name]) => name));
  expect(used).toEqual(defined);
});
