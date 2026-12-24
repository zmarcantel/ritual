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

test("a field the spec doesn't list is refused, wherever it is", () => {
  expect(() => spec.checkPush("ws/v1/machine/snapshot", { presure: 1 })).toThrow(
    "has presure, which isn't in the spec",
  );
  expect(() => spec.checkReply("GET /api/v1/machine/state", 200, { presure: 1 })).toThrow("has presure");
  expect(() => spec.checkRequest("POST /api/v1/beans", { roaster: "A", name: "B", contry: "C" })).toThrow("has contry");
  expect(() => spec.checkCommand("ws/v1/display", { command: "setBrightness", brightnes: 1 })).toThrow("has brightnes");
  // Inside another object.
  const profile = { version: "2", title: "A", steps: [{ name: "B", presure: 1 }] };
  expect(() => spec.checkRequest("POST /api/v1/machine/profile", profile)).toThrow(/steps\/0 has presure/);
});

test("a schema made of several still takes the fields of each", () => {
  const error = { kind: "scale", severity: "error", timestamp: "2026-01-01T08:00:00Z", message: "Gone" };
  const devices = (extra: object) => ({
    timestamp: "2026-01-01T08:00:00Z",
    devices: [],
    scanning: false,
    connectionStatus: { error: { ...error, ...extra } },
  });
  expect(() => spec.checkPush("ws/v1/devices", devices({}))).not.toThrow();
  expect(() => spec.checkPush("ws/v1/devices", devices({ kid: 1 }))).toThrow("has kid");
});

test("an object that lists no fields can hold anything", () => {
  const values = { anything: 1 };
  expect(() => spec.checkPush("ws/v1/sensors/{id}/snapshot", { id: "basket", values })).not.toThrow();
});

test("a query is read as the types in the spec", () => {
  const read = (query: string) => spec.readQuery("GET /api/v1/shots", new URLSearchParams(query));
  expect(read("limit=5&search=5")).toEqual({ limit: 5, search: "5" });
  expect(read("ids=a")).toEqual({ ids: ["a"] });
  expect(read("ids=a&ids=b")).toEqual({ ids: ["a", "b"] });
  expect(read("")).toEqual({});
  expect(spec.readQuery("GET /api/v1/machine/state", new URLSearchParams())).toBeUndefined();
});

test("a query Decaid wouldn't understand is refused", () => {
  const read = (query: string) => () => spec.readQuery("GET /api/v1/shots", new URLSearchParams(query));
  expect(read("limit=banana")).toThrow("/limit must be integer");
  expect(read("limit=1&limit=2")).toThrow("/limit must be integer");
  expect(read("limmit=5")).toThrow("has limmit, which isn't in the spec");
});

test("a name in a path has to be one the spec allows", () => {
  expect(() => spec.checkParams("PUT /api/v1/machine/state/{newState}", { newState: "espresso" })).not.toThrow();
  expect(() => spec.checkParams("PUT /api/v1/machine/state/{newState}", { newState: "expresso" })).toThrow("/newState");
});

test("a date has to be one", () => {
  const push = (timestamp: string) => () => spec.checkPush("ws/v1/machine/snapshot", { timestamp });
  expect(push("2026-01-01T08:00:00Z")).not.toThrow();
  expect(push("yesterday")).toThrow('must match format "date-time"');
});
