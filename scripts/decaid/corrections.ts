// Decaid v0.9.5's REST spec isn't quite valid OpenAPI, and orval refuses it. These are the same corrections as
// https://github.com/decentespresso/decaid/pull/1482. Once we pin a release that has them, delete this file: a
// correction that's no longer needed throws, so you'll be told.

type Node = Record<string, any>; // oxlint-disable-line typescript/no-explicit-any -- a spec can hold anything

/** Returns the spec with its known mistakes corrected. */
export function correctRestSpec(original: object): object {
  const spec: Node = structuredClone(original);

  const source = parameter(spec, "/api/v1/machine/calibration/{target}", "get", "source");
  take(source, "default", "current");
  source.schema = { allOf: [source.schema], default: "current" };

  for (const [path, method] of [
    ["/api/v1/store/{namespace}", "get"],
    ["/api/v1/store/{namespace}/{key}", "get"],
    ["/api/v1/store/{namespace}/{key}", "post"],
    ["/api/v1/store/{namespace}/{key}", "delete"],
  ] as const) {
    const namespace = parameter(spec, path, method, "namespace");
    take(namespace, "value", "default");
    namespace.example = "default";
  }

  const shotIds = spec.paths["/api/v1/shots/ids"]?.get?.responses?.["200"];
  if (!shotIds || shotIds.description !== undefined) throw notNeeded("the description of /api/v1/shots/ids");
  shotIds.description = "Array of shot IDs";

  return spec;
}

function parameter(spec: Node, path: string, method: string, name: string): Node {
  const found = spec.paths[path]?.[method]?.parameters?.find((each: Node) => each.name === name);
  if (!found) throw notNeeded(`${name} in ${method} ${path}`);
  return found;
}

/** Removes a misplaced field, after checking that it's still there. */
function take(node: Node, field: string, expected: string): void {
  if (node[field] !== expected) throw notNeeded(`${field} in ${node.name}`);
  delete node[field];
}

function notNeeded(what: string): Error {
  return new Error(
    `Decaid's REST spec has changed: ${what} isn't the mistake we correct any more.\n` +
      `  If Decaid has fixed it, delete that correction from scripts/decaid/corrections.ts.`,
  );
}
