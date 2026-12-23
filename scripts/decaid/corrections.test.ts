// @vitest-environment node

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { parse } from "yaml";
import { correctRestSpec } from "./corrections.ts";

const pinned = async () => parse(await readFile(join(import.meta.dirname, "../../.decaid/rest_v1.yml"), "utf8"));

test("moves the misplaced fields, and leaves the original alone", async () => {
  const original = await pinned();
  const before = structuredClone(original);

  const { paths } = correctRestSpec(original) as typeof original;

  expect(original).toEqual(before);
  expect(paths["/api/v1/machine/calibration/{target}"].get.parameters[1]).toMatchObject({
    name: "source",
    schema: { default: "current" },
  });
  expect(paths["/api/v1/store/{namespace}"].get.parameters[0]).not.toHaveProperty("value");
  expect(paths["/api/v1/shots/ids"].get.responses["200"].description).toBe("Array of shot IDs");
});

test("says so when a correction is no longer needed", async () => {
  const corrected = correctRestSpec(await pinned());

  expect(() => correctRestSpec(corrected)).toThrow("delete that correction");
});
