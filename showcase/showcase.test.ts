import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { expect, test } from "vitest";

/** These have no look of their own, or are only ever in another one: the panel is what a value button opens, and the text field suggests. */
const NOT_SHOWN = ["Caught", "CommandButton", "Contained", "Panel", "Section", "Suggesting"];

test("every component is in the showcase", () => {
  const source = readFileSync(join(import.meta.dirname, "Showcase.tsx"), "utf8");
  const files = globSync("../src/components/*.tsx", { cwd: import.meta.dirname }).filter(
    (file) => !file.includes(".test."),
  );
  const missing = files
    .map((file) => basename(file, ".tsx"))
    .filter((name) => !NOT_SHOWN.includes(name) && !source.includes(`components/${name}.tsx`));
  expect(files.length).toBeGreaterThan(15);
  expect(missing).toEqual([]);
});
