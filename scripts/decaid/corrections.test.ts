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

const store = "/api/v1/store/{namespace}";
test.for([
  ["/api/v1/machine/calibration/{target}", "get", "default in source"],
  [store, "get", "value in namespace"],
  [`${store}/{key}`, "get", "value in namespace"],
  [`${store}/{key}`, "post", "value in namespace"],
  [`${store}/{key}`, "delete", "value in namespace"],
  ["/api/v1/shots/ids", "get", "the description of /api/v1/shots/ids"],
] as const)("says so when Decaid has corrected %s %s itself", async ([path, method, what]) => {
  const spec = await pinned();
  const corrected = correctRestSpec(spec) as typeof spec;
  spec.paths[path][method] = corrected.paths[path][method];

  expect(() => correctRestSpec(spec)).toThrow(`${what} isn't the mistake we correct any more`);
});
