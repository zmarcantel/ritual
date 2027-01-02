// @vitest-environment node

import { afterEach, expect, test } from "vitest";
import { DEVIATIONS } from "../faults/deviations.ts";
import { simulate } from "../simulate.ts";
import { MockSensors } from "../devices/sensors.ts";
import { listen, request } from "./client.ts";
import { sample, type Schema } from "./sample.ts";
import { MockDecaid } from "./server.ts";
import { Spec } from "./spec.ts";

const spec = await Spec.load();
let mock: MockDecaid | undefined;
// Not every test needs one.
afterEach(async () => {
  await mock?.close();
  mock = undefined;
});

// The mock checks what it's asked and what it answers, and hangs up if that doesn't match the spec.
test("every route answers", async () => {
  mock = await MockDecaid.start({ stubs: true });
  expect(spec.routes.length).toBeGreaterThan(150);
  const problems: string[] = [];
  for (const route of spec.routes) {
    const [method = ""] = route.split(" ");
    const { path, type, body } = spec.sampleRequest(route);
    const content = type === "application/json" ? JSON.stringify(body) : (body as string | undefined);
    try {
      const response = await fetch(`http://${mock.host}${path}`, {
        method,
        headers: type ? { "Content-Type": type } : {},
        body: content ?? null,
      });
      const text = await response.text();
      if (response.headers.get("Content-Type") === "application/json") JSON.parse(text);
      // Decaid never does this one, so its spec only has reasons why not.
      if (!response.ok && route !== "POST /api/v1/plugins/install") problems.push(`${route}: ${response.status}`);
    } catch {
      problems.push(`${route}: ${mock.failures.splice(0).join(", ")}`);
    }
  }
  expect(problems).toEqual([]);
});

test("every channel sends something", async () => {
  mock = await MockDecaid.start({ stubs: true });
  expect(spec.channels.length).toBeGreaterThan(10);
  const silent: string[] = [];
  for (const channel of spec.channels) {
    const { received } = await listen(mock, channel.replace(/\{\w+\}/g, "one"));
    if ((await received()).length !== 1) silent.push(channel);
  }
  expect(silent).toEqual([]);
});

test("what's known to differ from the spec is simulated, and never a stub", async () => {
  mock = await MockDecaid.start();
  const services = Object.values(simulate(mock)).map(({ service }) => service);
  const simulated: ReadonlySet<string> = new Set(
    services.flatMap(({ routes, channels }) => [...Object.keys(routes), ...Object.keys(channels)]),
  );
  const deviating = DEVIATIONS.flatMap((deviation): readonly string[] =>
    deviation.type === "reshaped"
      ? [...Object.keys(deviation.replies ?? {}), ...Object.keys(deviation.pushes ?? {})]
      : deviation.covers,
  );
  expect(deviating.filter((endpoint) => !simulated.has(endpoint))).toEqual([]);
});

test("a service answers instead of a stub", async () => {
  mock = await MockDecaid.start({ deviations: [], stubs: true });
  const { service } = mock.add(new MockSensors(mock.clock));
  expect(await request(mock, "GET", "/api/v1/sensors")).toEqual({ status: 200, body: [] });
  // It says nothing until it has measured something.
  service.addBasket("one");
  expect(await (await listen(mock, "ws/v1/sensors/one/snapshot")).received()).toEqual([]);
});

test("a stub is just as strict about what it's sent", async () => {
  mock = await MockDecaid.start({ stubs: true });
  await expect(request(mock, "POST", "/api/v1/beans", { roaster: 5 })).rejects.toThrow("fetch failed");
  expect(String(mock.failures.splice(0))).toContain("doesn't match the spec");
});

test("without stubs, what no service covers is an error", async () => {
  mock = await MockDecaid.start();
  await expect(request(mock, "GET", "/api/v1/beans")).rejects.toThrow("fetch failed");
  expect(String(mock.failures.splice(0))).toContain("Nothing in this mock answers GET /api/v1/beans");
});

test("an example of a schema", () => {
  const node: Schema = {
    type: "object",
    properties: {
      given: { type: "string", example: "mine" },
      falsy: { type: "integer", example: 0, minimum: 0 },
      kind: { enum: ["a", "b"] },
      hash: { type: "string", pattern: "^[0-9a-f]{64}$" },
      one: { maxProperties: 1, properties: { a: { type: "null" }, b: { type: "null" } } },
      above: { type: "number", exclusiveMinimum: 0 },
      within: { type: "integer", minimum: 5 },
      when: { type: "string", format: "date-time" },
      maybe: { anyOf: [{ type: "boolean" }, { type: "null" }] },
      both: { allOf: [{ properties: { a: { type: "string" } } }, { properties: { b: { type: "null" } } }] },
      children: { type: "array", items: { $ref: "node" } },
      parent: { $ref: "node" },
    },
  };
  expect(sample({ $ref: "node" }, () => node)).toEqual({
    given: "mine",
    falsy: 0,
    kind: "a",
    hash: "0".repeat(64),
    one: { a: null },
    above: 1,
    within: 5,
    when: "2026-01-01T08:00:00.000Z",
    maybe: false,
    both: { a: "text", b: null },
    children: [],
  });
});
