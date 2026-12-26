// @vitest-environment node

import { once } from "node:events";
import { connect, type Socket } from "node:net";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import type { Fault } from "../faults/fault.ts";
import { answer, disconnect, raw, send, silence, status, tampered } from "../faults/outcome.ts";
import { MockDecaid } from "./server.ts";
import type { Service } from "./service.ts";
import { toText } from "./text.ts";
import { millis, seconds, type Millis } from "./units.ts";

type TestRoute = "GET /api/v1/machine/state" | "PUT /api/v1/display/brightness";
type TestChannel = "ws/v1/machine/snapshot" | "ws/v1/display" | "ws/v1/sensors/{id}/snapshot";
type TestFault = Fault<TestRoute, TestChannel>;

/** A machine whose pressure goes up by 1 on each tick. */
class TestMachine implements Service<TestRoute, TestChannel> {
  readonly state = { report: { pressure: 0 }, brightness: 50 };

  readonly routes: Service<TestRoute, TestChannel>["routes"] = {
    "GET /api/v1/machine/state": () => ({ status: 200, body: this.state.report }),
    "PUT /api/v1/display/brightness": ({ body }) => {
      this.state.brightness = body.brightness;
      return { status: 200, body: this.#display() };
    },
  };
  readonly channels: Service<TestRoute, TestChannel>["channels"] = {
    "ws/v1/machine/snapshot": {},
    "ws/v1/display": {
      greet: () => this.#display(),
      receive: (_, publish) => publish("ws/v1/display", this.#display()),
    },
    "ws/v1/sensors/{id}/snapshot": {},
  };

  tick() {
    this.state.report.pressure++;
  }
  emit: Service<TestRoute, TestChannel>["emit"] = (_, publish) => {
    publish("ws/v1/machine/snapshot", { pressure: this.state.report.pressure });
    publish("ws/v1/sensors/{id}/snapshot", { id: "basket", values: {} }, { id: "basket" });
  };

  #display() {
    return { brightness: this.state.brightness };
  }
}

/** Most of these services are made up, so Decaid's deviations would only be in the way. */
const startBySpec = () => MockDecaid.start({ deviations: [] });

let mock: MockDecaid;
let machine: TestMachine;
beforeEach(async () => {
  mock = await startBySpec();
  machine = new TestMachine();
});
afterEach(() => {
  vi.useRealTimers();
  return mock.close();
});

/** From here on, the test moves what `run` tells the time by. The rest stays real, because the network needs it. */
const pretendRealTime = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });

const get = async (path: string, init?: RequestInit) => {
  const response = await fetch(`http://${mock.host}${path}`, init);
  return { status: response.status, body: await response.text() };
};
const STATE = "/api/v1/machine/state";

/** A fault's `onReply` that also says when the mock has a request, and has done what the fault asked for. */
function whenAsked(onReply: NonNullable<TestFault["onReply"]>) {
  const { promise: asked, resolve } = Promise.withResolvers<void>();
  const wrapped: typeof onReply = (reply) => {
    // Immediates run after whatever is going on now.
    setImmediate(resolve);
    return onReply(reply);
  };
  return { onReply: wrapped, asked };
}

async function listen(channel: string) {
  const socket = new WebSocket(`ws://${mock.host}/${channel}`);
  const received: unknown[] = [];
  socket.on("message", (data) => received.push(toText(data)));
  socket.on("error", () => {});
  await once(socket, "open");
  /** Waits for everything sent so far: the answer to a ping comes after it. */
  const settle = async () => {
    socket.ping();
    await once(socket, "pong");
    return received;
  };
  return { socket, received, settle };
}

test("answers a route from a service's state", async () => {
  mock.add(machine);
  mock.advance(millis(300));
  expect(await get(STATE)).toEqual({ status: 200, body: `{"pressure":3}` });
});

test("answers with the service's status, as JSON", async () => {
  const error = { error: "No such shot" };
  mock.add({
    state: {},
    routes: { "GET /api/v1/shots/{id}": () => ({ status: 404, body: error }) },
    channels: {},
  } satisfies Service<"GET /api/v1/shots/{id}", never>);
  const response = await fetch(`http://${mock.host}/api/v1/shots/1`);
  expect(response.status).toBe(404);
  expect(response.headers.get("Content-Type")).toBe("application/json");
  expect(await response.json()).toEqual(error);
});

test("gives a service the names in the path, and the query as the types in the spec", async () => {
  const asked: object[] = [];
  mock.add({
    state: {},
    routes: {
      "GET /api/v1/shots": ({ query }) => (asked.push({ query }), { status: 304, body: undefined }),
      "PUT /api/v1/machine/state/{newState}": ({ params }) => (
        asked.push({ params }),
        { status: 200, body: undefined }
      ),
    },
    channels: {},
  } satisfies Service<"GET /api/v1/shots" | "PUT /api/v1/machine/state/{newState}", never>);
  await get("/api/v1/shots?limit=5");
  await get("/api/v1/machine/state/idle", { method: "PUT" });
  expect(asked).toEqual([{ query: { limit: 5 } }, { params: { newState: "idle" } }]);
});

test("a request can make a service send something", async () => {
  mock.add({
    state: {},
    routes: {
      "PUT /api/v1/display/brightness": ({ body }, publish) => {
        publish("ws/v1/display", body);
        return { status: 200, body };
      },
    },
    channels: { "ws/v1/display": {} },
  } satisfies Service<"PUT /api/v1/display/brightness", "ws/v1/display">);
  const { settle } = await listen("ws/v1/display");
  await get("/api/v1/display/brightness", { method: "PUT", body: `{"brightness":20}` });
  expect(await settle()).toEqual([`{"brightness":20}`]);
});

test("every service moves on before any of them sends", () => {
  const events: string[] = [];
  for (const name of ["machine", "scale"]) {
    const tick = () => void events.push(`${name} moves on`);
    const emit = () => void events.push(`${name} sends`);
    mock.add({ state: {}, routes: {}, channels: {}, tick, emit } satisfies Service<never, never>);
  }
  mock.advance(millis(100));
  expect(events).toEqual(["machine moves on", "scale moves on", "machine sends", "scale sends"]);
});

test("sends a channel's messages as the clock moves", async () => {
  mock.add(machine);
  const { settle } = await listen("ws/v1/machine/snapshot");
  mock.advance(millis(200));
  expect(await settle()).toEqual([`{"pressure":1}`, `{"pressure":2}`]);
});

test("greets a new listener, and handles what it sends", async () => {
  mock.add(machine);
  const { socket, settle } = await listen("ws/v1/display");
  machine.state.brightness = 20;
  socket.send(`{"command":"setBrightness","brightness":20}`);
  await settle();
  expect(await settle()).toEqual([`{"brightness":50}`, `{"brightness":20}`]);
});

test("only greets the listener that's new", async () => {
  mock.add(machine);
  const first = await listen("ws/v1/display");
  await listen("ws/v1/display");
  expect(await first.settle()).toHaveLength(1);
});

test("only the listener that's new gets what a fault makes of its greeting", async () => {
  mock.add(machine).use(() => ({ onReply: () => tampered(() => null), onPush: () => tampered(() => null) }));
  const first = await listen("ws/v1/display");
  await listen("ws/v1/display");
  expect(await first.settle()).toEqual(["null"]);
});

test("a command Decaid wouldn't understand fails the test", async () => {
  mock.add(machine);
  const { socket } = await listen("ws/v1/display");
  socket.send(`{"command":"explode"}`);
  await once(socket, "close");
  await expect(mock.close()).rejects.toThrow("The message to ws/v1/display doesn't match the spec");
  mock = await startBySpec();
});

test("a wrong command sent just before the mock closes still fails the test", async () => {
  mock.add(machine);
  const { socket } = await listen("ws/v1/display");
  socket.send(JSON.stringify({ command: "explode" }));
  await expect(mock.close()).rejects.toThrow("doesn't match the spec");
});

test("so does one from a listener that then hangs up", async () => {
  mock.add(machine);
  const { socket } = await listen("ws/v1/display");
  socket.send(JSON.stringify({ command: "explode" }));
  socket.close();
  await expect(mock.close()).rejects.toThrow("doesn't match the spec");
});

test("a channel with an id only sends what's for that id", async () => {
  mock.add(machine);
  const basket = await listen("ws/v1/sensors/basket/snapshot");
  const other = await listen("ws/v1/sensors/other/snapshot");
  mock.advance(millis(100));
  expect(await basket.settle()).toHaveLength(1);
  expect(await other.settle()).toHaveLength(0);
});

test("a wrong answer never reaches the client, and fails the test", async () => {
  machine.state.report.pressure = "high" as never;
  mock.add(machine);
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("The 200 answer to GET /api/v1/machine/state doesn't match the spec");
  mock = await startBySpec();
});

test("a wrong message throws where the clock was moved", () => {
  // JSON has no NaN, and would send null.
  machine.state.report.pressure = NaN;
  mock.add(machine);
  expect(() => mock.advance(millis(100))).toThrow("ws/v1/machine/snapshot doesn't match the spec");
});

test("a request Decaid wouldn't understand fails the test", async () => {
  mock.add(machine);
  await expect(get("/api/v1/espresso")).rejects.toThrow("fetch failed");
  await expect(get("/api/v1/scale/tare", { method: "PUT" })).rejects.toThrow("fetch failed");
  await expect(get("/api/v1/display/brightness", { method: "PUT", body: `{"brightness":"full"}` })).rejects.toThrow(
    "fetch failed",
  );

  const messages = mock.failures.splice(0).map(String);
  expect(messages).toEqual([
    expect.stringContaining("Decaid has no route GET /api/v1/espresso"),
    expect.stringContaining("Nothing in this mock answers PUT /api/v1/scale/tare"),
    expect.stringContaining("The body sent to PUT /api/v1/display/brightness doesn't match the spec"),
  ]);
});

test("a channel Decaid doesn't have, or that no service covers, fails the test", async () => {
  mock.add(machine);
  await expect(listen("ws/v1/espresso")).rejects.toThrow("socket hang up");
  await expect(listen("ws/v1/scale/snapshot")).rejects.toThrow("socket hang up");
  expect(mock.failures.splice(0).map(String)).toEqual([
    expect.stringContaining("Decaid has no channel /ws/v1/espresso"),
    expect.stringContaining("Nothing in this mock covers ws/v1/scale/snapshot"),
  ]);
});

test("a command that the service doesn't handle fails the test", async () => {
  mock.add({ state: {}, routes: {}, channels: { "ws/v1/display": {} } } satisfies Service<never, "ws/v1/display">);
  const { socket } = await listen("ws/v1/display");
  socket.send(JSON.stringify({ command: "setBrightness", brightness: 20 }));
  await expect(mock.close()).rejects.toThrow("doesn't handle what's sent to ws/v1/display");
  mock = await startBySpec();
});

test("several mistakes are all reported", async () => {
  await expect(get("/api/v1/one")).rejects.toThrow("fetch failed");
  await expect(get("/api/v1/two")).rejects.toThrow("fetch failed");
  const error: unknown = await mock.close().catch((error: unknown) => error);
  expect(error).toBeInstanceOf(AggregateError);
  expect((error as AggregateError).errors.map(String)).toEqual([
    expect.stringContaining("/api/v1/one"),
    expect.stringContaining("/api/v1/two"),
  ]);
  mock = await startBySpec();
});

test("a request's mistake also fails the test when the clock is next moved", async () => {
  mock.add(machine);
  await expect(get(`${STATE}?nonsense=1`)).rejects.toThrow("fetch failed");
  expect(() => mock.advance(millis(100))).toThrow("has nonsense, which isn't in the spec");
});

test("a channel's query that isn't in the spec fails the test", async () => {
  mock.add(machine);
  await expect(listen("ws/v1/display?nonsense=1")).rejects.toThrow("socket hang up");
  await expect(mock.close()).rejects.toThrow("The query of ws/v1/display has nonsense, which isn't in the spec");
  mock = await startBySpec();
});

test.for([
  ["the headers", "PUT /api/v1/display/brightness HTTP/1.1\r\nHo"],
  ["the body", `PUT /api/v1/display/brightness HTTP/1.1\r\nHost: mock\r\nContent-Length: 17\r\n\r\n{"bri`],
])("someone hanging up halfway through %s of a request isn't a mistake", async ([, text = ""]) => {
  mock.add(machine);
  const { port } = new URL(`http://${mock.host}`);
  const socket = connect(Number(port), "127.0.0.1").end(text);
  await once(socket, "close");
  await expect(mock.close()).resolves.toBeUndefined();
  mock = await startBySpec();
});

test("something that isn't HTTP, or isn't a WebSocket, fails the test instead of being answered", async () => {
  mock.add(machine);
  const { port } = new URL(`http://${mock.host}`);
  const send = async (text: string) => {
    const socket = connect(Number(port), "127.0.0.1");
    let answer = "";
    socket.on("data", (data) => (answer += String(data)));
    socket.end(text);
    await once(socket, "close");
    return answer;
  };
  expect(await send("nonsense\r\n\r\n")).toBe("");
  const upgrade = "GET /ws/v1/display HTTP/1.1\r\nHost: mock\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n";
  expect(await send(upgrade)).toBe("");
  expect(mock.failures.splice(0).map(String)).toEqual([
    expect.stringContaining("Parse Error"),
    expect.stringContaining("Sec-WebSocket-Key"),
  ]);
});

test("a broken WebSocket message fails the test", async () => {
  mock.add(machine);
  const { socket } = await listen("ws/v1/display");
  // Straight to the connection beneath, past what would have made it valid.
  (socket as unknown as { _socket: Socket })._socket.write(Buffer.from([0xff, 0xff, 0xff]));
  await once(socket, "close");
  await expect(mock.close()).rejects.toThrow("Invalid WebSocket frame");
  mock = await startBySpec();
});

test("two services can't cover the same thing", () => {
  mock.add(machine);
  expect(() => mock.add(new TestMachine())).toThrow("Two services both cover");
});

test("a fault on a tick is in time for what's sent on it", async () => {
  mock.add(machine).use(() => ({
    onTick: (now) => {
      if (now >= 200) machine.state.report.pressure = 9;
      return undefined;
    },
  }));
  const { settle } = await listen("ws/v1/machine/snapshot");
  mock.advance(millis(300));
  expect(await settle()).toEqual([`{"pressure":1}`, `{"pressure":9}`, `{"pressure":9}`]);
});

test("a fault can't change the service through the message it's given", async () => {
  mock.add(machine).use(() => ({
    onReply: (reply) => {
      if (reply.route === "GET /api/v1/machine/state" && reply.body) reply.body.pressure = 99;
      return answer(reply);
    },
  }));
  expect((await get(STATE)).body).toBe(`{"pressure":99}`);
  expect(machine.state.report.pressure).toBe(0);
});

test("an error in a fault fails the test, and isn't sent", async () => {
  mock.add(machine).use(() => ({
    onReply: () => {
      throw new Error("a bug in a fault");
    },
  }));
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("a bug in a fault");
  mock = await startBySpec();
});

test.for<[string, TestFault["onReply"], { status: number; body: string }]>([
  ["tampered", () => tampered(() => null), { status: 200, body: "null" }],
  ["status", () => status(503, { error: "busy" }), { status: 503, body: `{"error":"busy"}` }],
  ["raw", () => raw("{oops"), { status: 200, body: "{oops" }],
])("answers a request with what the fault asks for: %s", async ([, onReply, expected]) => {
  mock.add(machine).use(() => ({ onReply }));
  expect(await get(STATE)).toEqual(expected);
});

test("can drop a request's connection", async () => {
  mock.add(machine).use(() => ({ onReply: () => disconnect() }));
  await expect(get(STATE)).rejects.toThrow("fetch failed");
});

// The mock closes as soon as it's done with the request. Anything it had sent by then would still arrive, so if the
// request fails, there was no answer.
test.for<[string, NonNullable<TestFault["onReply"]>, Millis]>([
  ["at all", () => silence(), seconds(60)],
  ["early", (reply) => answer(reply, { delay: seconds(2) }), seconds(1.9)],
])("can leave a request waiting, and not answer it %s", async ([, fault, wait]) => {
  const { onReply, asked } = whenAsked(fault);
  mock.add(machine).use(() => ({ onReply }));
  const closed = asked.then(() => {
    mock.advance(wait);
    return mock.close();
  });
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await closed;
  mock = await startBySpec();
});

test("can answer a request late", async () => {
  const { onReply, asked } = whenAsked((reply) => answer(reply, { delay: seconds(2) }));
  mock.add(machine).use(() => ({ onReply }));
  const response = get(STATE);
  await asked;
  mock.advance(seconds(2));
  expect(await response).toEqual({ status: 200, body: `{"pressure":0}` });
});

test("does what a fault asks for on a channel", async () => {
  const outcomes: TestFault["onPush"][] = [
    (push) => send(push, { copies: 2 }),
    () => silence(),
    () => tampered(() => ({ pressure: null })),
    () => raw("{oops"),
    (push) => send(push, { delay: millis(150) }),
    (push) => send(push),
    () => disconnect(),
  ];
  mock.add(machine).use(() => ({
    onPush: (push) => {
      const outcome = push.channel === "ws/v1/machine/snapshot" && outcomes.shift();
      return outcome ? outcome(push) : send(push);
    },
  }));
  const { socket, received, settle } = await listen("ws/v1/machine/snapshot");

  mock.advance(millis(600));
  await settle();
  // The fifth is 150 ms late, so the sixth overtakes it.
  expect(received).toEqual([`{"pressure":1}`, `{"pressure":1}`, `{"pressure":null}`, "{oops", `{"pressure":6}`]);

  mock.advance(millis(50));
  await settle();
  expect(received.at(-1)).toBe(`{"pressure":5}`);

  mock.advance(millis(50));
  await once(socket, "close");
});

test("a fault can't give a channel what only a request can have, or the other way round", () => {
  // These only have to not compile: `npm run typecheck` fails if one of them does.
  const wrong: TestFault[] = [
    // @ts-expect-error -- a channel has no status codes
    { onPush: () => status(503, { error: "busy" }) },
    // @ts-expect-error -- and nothing asked, so there's nothing to answer
    { onTick: () => answer({ route: "GET /api/v1/machine/state", status: 200, body: {} }) },
    // @ts-expect-error -- a request gets one answer
    { onReply: (reply) => send(reply, { copies: 2 }) },
  ];
  expect(wrong).toHaveLength(3);
});

test("a fault that says its message is fine, when it isn't, fails the test", async () => {
  const pressure = NaN;
  mock.add(machine).use(() => ({
    onPush: () => send({ channel: "ws/v1/machine/snapshot", body: { pressure } }),
    onReply: () => answer({ route: "GET /api/v1/machine/state", status: 200, body: { pressure } }),
  }));
  expect(() => mock.advance(millis(100))).toThrow("ws/v1/machine/snapshot doesn't match the spec");
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("The 200 answer to GET /api/v1/machine/state doesn't match the spec");
  mock = await startBySpec();
});

test("a fault can't hide a mistake in the service", async () => {
  machine.state.report.pressure = NaN;
  mock.add(machine).use(() => ({ onReply: () => tampered(() => null), onPush: () => tampered(() => null) }));
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("doesn't match the spec");
  mock = await startBySpec();
  mock.add(machine).use(() => ({ onReply: () => tampered(() => null), onPush: () => tampered(() => null) }));
  expect(() => mock.advance(millis(100))).toThrow("doesn't match the spec");
});

test("a fault can't answer a different request", async () => {
  mock.add(machine).use(() => ({
    onReply: () => answer({ route: "PUT /api/v1/display/brightness", status: 200, body: { brightness: 1 } }),
  }));
  await expect(get(STATE)).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("the request was GET /api/v1/machine/state");
  mock = await startBySpec();
});

test("a wrong name in a path fails the test", async () => {
  const state: Service<"PUT /api/v1/machine/state/{newState}", never> = {
    state: {},
    routes: { "PUT /api/v1/machine/state/{newState}": () => ({ status: 200, body: undefined }) },
    channels: {},
  };
  mock.add(state);
  expect((await get("/api/v1/machine/state/espresso", { method: "PUT" })).status).toBe(200);
  await expect(get("/api/v1/machine/state/expresso", { method: "PUT" })).rejects.toThrow("fetch failed");
  await expect(mock.close()).rejects.toThrow("The path of PUT /api/v1/machine/state/{newState}");
  mock = await startBySpec();
});

test("a fault's message only goes to whoever it's for", async () => {
  mock.add(machine).use(() => ({
    onTick: () =>
      send({
        channel: "ws/v1/sensors/{id}/snapshot",
        params: { id: "other" },
        body: { id: "other", values: {} },
      }),
  }));
  const basket = await listen("ws/v1/sensors/basket/snapshot");
  const other = await listen("ws/v1/sensors/other/snapshot");
  mock.advance(millis(100));
  expect(await basket.settle()).toEqual([`{"id":"basket","values":{}}`]);
  expect(await other.settle()).toEqual([`{"id":"other","values":{}}`]);
});

test("a wrong message from a fault on a tick is a bug, and isn't sent", () => {
  mock.add(machine).use(() => ({
    onTick: () => send({ channel: "ws/v1/machine/snapshot", body: { pressure: NaN } }),
  }));
  expect(() => mock.advance(millis(100))).toThrow("ws/v1/machine/snapshot doesn't match the spec");
});

test("what goes wrong while time passes by itself fails the test", async () => {
  pretendRealTime();
  machine.state.report.pressure = NaN;
  mock.add(machine);
  mock.run(100);
  vi.advanceTimersByTime(1);
  await expect(mock.close()).rejects.toThrow("doesn't match the spec");
  mock = await startBySpec();
});

test("time stops when the mock does", async () => {
  pretendRealTime();
  mock.run(100);
  vi.advanceTimersByTime(10);
  expect(mock.clock.now).toBe(1_000);
  await mock.close();
  vi.advanceTimersByTime(10);
  expect(mock.clock.now).toBe(1_000);
  mock = await startBySpec();
});

test("a fault can drop the connection between messages", async () => {
  mock.add(machine).use(() => ({ onTick: (now) => (now === 200 ? disconnect() : undefined) }));
  const { socket, received } = await listen("ws/v1/machine/snapshot");
  mock.advance(millis(300));
  await once(socket, "close");
  expect(received).toEqual([`{"pressure":1}`]);
});

describe("with a skin of its own", () => {
  const skinOrigin = "http://192.0.2.1:24800";
  const elsewhere = "http://192.0.2.1:3000";
  beforeEach(async () => {
    await mock.close();
    mock = await MockDecaid.start({ deviations: [], skinOrigin });
    mock.add(machine);
  });
  const ask = (method: string, headers: Record<string, string>) =>
    fetch(`http://${mock.host}/api/v1/machine/state`, { method, headers });

  test("the skin may read the answers, and is told so when it asks first", async () => {
    const answers = await Promise.all([ask("GET", { Origin: skinOrigin }), ask("OPTIONS", { Origin: skinOrigin })]);
    for (const { status, headers } of answers) {
      expect(status).toBe(200);
      expect(headers.get("Access-Control-Allow-Origin")).toBe(skinOrigin);
      expect(headers.get("Access-Control-Allow-Methods")).toContain("PUT");
    }
  });

  test("a page from elsewhere is refused, and what isn't a page isn't", async () => {
    expect((await ask("GET", { Origin: elsewhere })).status).toBe(403);
    expect((await ask("GET", {})).status).toBe(200);
  });

  test.for([
    [skinOrigin, "open"],
    [elsewhere, "refused"],
  ] as const)("a channel for a page at %s is %s", async ([origin, expected]) => {
    const socket = new WebSocket(`ws://${mock.host}/ws/v1/display`, { origin });
    const result = await new Promise((resolve) => {
      socket.once("open", () => resolve("open"));
      socket.once("error", ({ message }) => resolve(message.includes("403") ? "refused" : message));
    });
    expect(result).toBe(expected);
    socket.terminate();
  });
});
