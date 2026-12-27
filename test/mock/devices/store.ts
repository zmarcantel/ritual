import type { Service } from "../server/service.ts";

type R =
  | "GET /api/v1/store/{namespace}"
  | "GET /api/v1/store/{namespace}/{key}"
  | "POST /api/v1/store/{namespace}/{key}"
  | "DELETE /api/v1/store/{namespace}/{key}";

/** Where skins keep things of their own. */
export class MockStore implements Service<R, never> {
  /** By namespace, and then by key. */
  readonly state: { readonly kept: Record<string, Record<string, unknown>> } = { kept: {} };
  readonly channels = {};
  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/store/{namespace}": ({ params, query }) => {
      const kept = this.state.kept[params.namespace] ?? {};
      return { status: 200, body: query?.full === "1" ? kept : Object.keys(kept) };
    },
    "GET /api/v1/store/{namespace}/{key}": ({ params }) => {
      const value = this.state.kept[params.namespace]?.[params.key];
      return value === undefined ? { status: 404, body: undefined } : { status: 200, body: value };
    },
    "POST /api/v1/store/{namespace}/{key}": ({ params, body }) => {
      (this.state.kept[params.namespace] ??= {})[params.key] = body;
      return { status: 200, body: {} };
    },
    "DELETE /api/v1/store/{namespace}/{key}": ({ params }) => {
      delete this.state.kept[params.namespace]?.[params.key];
      return { status: 200, body: {} };
    },
  };
}
