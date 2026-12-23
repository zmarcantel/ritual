// @vitest-environment node

import { expect, test } from "vitest";
import { Spec } from "./spec.ts";

const spec = await Spec.load();

test("a route or channel with an exact name is preferred to one with a parameter", () => {
  expect(spec.findRoute("GET", "/api/v1/profiles/defaults")).toEqual({
    name: "GET /api/v1/profiles/defaults",
    params: {},
  });
  expect(spec.findRoute("GET", "/api/v1/profiles/my%20own")).toEqual({
    name: "GET /api/v1/profiles/{id}",
    params: { id: "my own" },
  });
  expect(spec.findChannel("/ws/v1/sensors/basket/snapshot")).toEqual({
    name: "ws/v1/sensors/{id}/snapshot",
    params: { id: "basket" },
  });
});

test("a body has to be there when the spec requires one, and mustn't be when it has none", () => {
  expect(() => spec.checkRequest("PUT /api/v1/machine/cupWarmer", undefined)).toThrow("needs a body");
  expect(() => spec.checkReply("PUT /api/v1/scale/tare", 200, undefined)).not.toThrow();
  expect(() => spec.checkReply("PUT /api/v1/scale/tare", 200, {})).toThrow("the spec has none");
});

test("a status the spec doesn't have is wrong", () => {
  expect(() => spec.checkReply("PUT /api/v1/scale/tare", 418, undefined)).toThrow("never answers 418");
});

// JSON Schema writes both of these differently, so they're converted.
test("null is only allowed where OpenAPI's `nullable` says so", () => {
  const bean = { roaster: "A", name: "B" };
  expect(() => spec.checkRequest("POST /api/v1/beans", { ...bean, country: null })).not.toThrow();
  expect(() => spec.checkRequest("POST /api/v1/beans", { ...bean, name: null })).toThrow("must be string");
});

test("a limit can leave out the limit itself, with OpenAPI's `exclusiveMinimum`", () => {
  const grinder = (step: number) => ({
    deviceId: "grinder",
    capabilities: [],
    controls: { grindSetting: { kind: "numeric", min: 0, max: 10, step } },
  });
  expect(() => spec.checkReply("GET /api/v1/grinder/info", 200, grinder(0.5))).not.toThrow();
  expect(() => spec.checkReply("GET /api/v1/grinder/info", 200, grinder(0))).toThrow("must be > 0");
});
