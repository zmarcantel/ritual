// @vitest-environment node

import { expect, test } from "vitest";
import { describeApiChanges, type Specs } from "./api-changes.ts";

const operation = (more: object = {}) => ({ responses: { 200: { description: "Fine" } }, ...more });
const specs = (rest: object, websocket: object = {}): Specs => ({ rest: { ...rest }, websocket: { ...websocket } });
const schemas = (all: object) => ({ components: { schemas: all } });
const describe = (before: Specs, after: Specs, used = "") => describeApiChanges(before, after, (name) => name === used);

test("says which routes were added, removed and changed, and which of them Ritual uses", () => {
  const before = specs({ paths: { "/a": { get: operation() }, "/b": { get: operation(), put: operation() } } });
  const after = specs({
    paths: { "/b": { get: operation({ requestBody: {} }), put: operation() }, "/c": { post: operation() } },
  });
  expect(describe(before, after, "GET /b")).toBe(
    "### Routes\n\n- Removed `GET /a`\n- Changed `GET /b`: added `requestBody` **(Ritual uses this)**\n- Added `POST /c`",
  );
});

test("says which fields of an object changed, and which values of an enum", () => {
  const before = specs(
    schemas({
      Shot: { type: "object", properties: { a: { type: "string" }, b: {}, description: { type: "string" } } },
      State: { type: "string", enum: ["idle", "sleeping"] },
      Strict: { properties: { a: {} }, required: [] },
    }),
  );
  const after = specs(
    schemas({
      Shot: { type: "object", properties: { a: { type: "number" }, c: {}, description: { type: "number" } } },
      State: { type: "string", enum: ["idle", "purging"] },
      Strict: { properties: { a: {} }, required: ["a"] },
    }),
  );
  const text = describe(before, after);
  expect(text).toContain("- Changed `Shot`: changed `a`, removed `b`, changed `description`, added `c`");
  expect(text).toContain("- Changed `State`: removed `sleeping`, added `purging`");
  expect(text).toContain("- Changed `Strict`: changed `required`");
});

test("another description isn't a change, not even beside one that is", () => {
  const path = (summary: string, more = {}) => specs({ paths: { "/a": { get: operation({ summary, ...more }) } } });
  expect(describe(path("Old"), path("New"))).toMatch(/^The API is the same/);
  expect(describe(path("Old"), path("New", { requestBody: {} }))).toMatch(/: added `requestBody`$/);
});

test("a field that's called description is a field like any other", () => {
  const shot = (type: string) => specs(schemas({ Shot: { properties: { description: { type } } } }));
  expect(describe(shot("string"), shot("number"))).toContain("- Changed `Shot`: changed `description`");
});

test("says what changed about a channel, by its address", () => {
  const channel = (address: string, action: string) =>
    specs(
      {},
      {
        channels: { scale: { address, messages: {} } },
        operations: { one: { action, channel: { $ref: "#/channels/scale" } } },
      },
    );
  const text = describe(channel("ws/scale", "send"), channel("ws/scale", "receive"), "ws/scale");
  expect(text).toBe("### Channels\n\n- Changed `ws/scale`: changed `actions` **(Ritual uses this)**");
});

test("a long list is cut short", () => {
  const paths = Object.fromEntries(Array.from({ length: 70 }, (_, index) => [`/${index}`, { get: operation() }]));
  expect(describe(specs({}), specs({ paths }))).toMatch(/- And 10 more$/);
});
