// Against the mock, over a real network connection.

import { afterEach, beforeEach, expect, expectTypeOf, onTestFinished, test, vi } from "vitest";
import type { MachineSnapshot as RestSnapshot } from "../../.decaid/rest.ts";
import type { MachineSnapshot } from "../../.decaid/websocket-schemas.ts";
import { disconnect, raw, silence, status, type ReplyOutcome } from "../../test/mock/faults/outcome.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { celsius, seconds } from "../../test/mock/server/units.ts";
import { simulate } from "../../test/mock/simulate.ts";
import { stopRitualsClock } from "../../test/simulation.ts";
import type { Route } from "./api.ts";
import { RETRY_AFTER_MS, type ChannelListener } from "./channel.ts";
import { ANSWER_LIMIT_MS } from "./request.ts";
import { createTransport, type Transport } from "./transport.ts";

let mock: MockDecaid;
let decaid: ReturnType<typeof simulate>;
let transport: Transport;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
});
afterEach(async () => {
  transport.close();
  await mock.close();
  vi.useRealTimers();
});

const STATE = "GET /api/v1/machine/state";

test("gives an answer with the type that Decaid documents", async () => {
  const answer = await transport.request(STATE);
  expect(answer).toMatchObject({ type: "ok", body: { state: { state: "idle" }, pressure: 0 } });
  if (answer.type === "ok") expectTypeOf(answer.body).toEqualTypeOf<RestSnapshot | undefined>();
});

test("sends a body, and fills in the names in a path", async () => {
  // Decaid answers both with `null`.
  const settings = await transport.request("POST /api/v1/machine/shotSettings", { body: { targetSteamTemp: 140 } });
  expect(settings).toEqual({ type: "ok", body: undefined });
  expect(decaid.machine.service.state.shotSettings).toEqual({ targetSteamTemp: 140 });

  const sleep = await transport.request("PUT /api/v1/machine/state/{newState}", { params: { newState: "sleeping" } });
  expect(sleep).toEqual({ type: "ok", body: undefined });
  expect(decaid.machine.service.status.state).toBe("sleeping");
});

test("a name can have any characters in it, such as a plugin's", async () => {
  decaid.sensors.service.addBasket("plugin:a/b?c d");
  const answer = await transport.request("GET /api/v1/sensors/{id}", { params: { id: "plugin:a/b?c d" } });
  expect(answer.type).toBe("ok");
});

test("sends a query, without what isn't given", async () => {
  const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
  onTestFinished(() => fetched.mockRestore());
  await transport.request("GET /api/v1/shots", { query: { limit: 5, search: "a & b", offset: undefined } });
  expect(fetched.mock.calls[0]?.[0]).toBe(`http://${mock.host}/api/v1/shots?limit=5&search=a+%26+b`);
});

test("says that a body is JSON", async () => {
  const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
  onTestFinished(() => fetched.mockRestore());
  await transport.request("POST /api/v1/machine/shotSettings", { body: { targetSteamTemp: 140 } });
  await transport.request(STATE);
  const [withBody, without] = fetched.mock.calls.map(([, init]) => init);
  expect(withBody).toMatchObject({ body: '{"targetSteamTemp":140}', headers: { "Content-Type": "application/json" } });
  expect(without).not.toHaveProperty("headers");
});

test("says why Decaid refused", async () => {
  decaid.machine.service.state.connected = false;
  expect(await transport.request(STATE)).toEqual({
    type: "refused",
    status: 500,
    reason: "DeviceNotConnectedException: machine not connected",
  });
});

test.for<[string, ReplyOutcome<never>, Awaited<ReturnType<Transport["request"]>>]>([
  ["a reason under another name", status(400, { type: "x", details: "why" }), refused(400, "why")],
  ["a reason that isn't text", status(400, { error: { code: 1 } }), refused(400, "HTTP 400")],
  ["an error without JSON", status(503, undefined), refused(503, "HTTP 503")],
  ["a connection that drops", disconnect(), { type: "unreachable" }],
  ["an answer that isn't JSON", raw("<html>"), { type: "unreadable" }],
  ["an empty answer", raw(""), { type: "ok", body: undefined }],
])("copes with %s", async ([, outcome, expected]) => {
  decaid.machine.use(() => ({ onReply: () => outcome }));
  expect(await transport.request(STATE)).toEqual(expected);
});
function refused(code: number, reason: string) {
  return { type: "refused" as const, status: code, reason };
}

// The mock can't say this, but what's between the tablet and Decaid could.
test("an error that isn't JSON is a refusal, and never a yes", async () => {
  const fetched = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 }));
  onTestFinished(() => fetched.mockRestore());
  expect(await transport.request("PUT /api/v1/scale/tare")).toEqual(refused(502, "HTTP 502"));
});

test("gives up on an answer that takes too long", async () => {
  const asked = new Promise<void>((resolve) => {
    decaid.machine.use(() => ({
      onReply() {
        resolve();
        return silence();
      },
    }));
  });
  const settled = vi.fn<() => void>();
  const answer = transport.request(STATE).finally(settled);
  await asked;
  await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(await answer).toEqual({ type: "unreachable" });
});

test("waits longer for what's known to take longer", async () => {
  const asked = new Promise<void>((resolve) => {
    decaid.devices.use(() => ({
      onReply() {
        resolve();
        return silence();
      },
    }));
  });
  const settled = vi.fn<() => void>();
  const limitMs = ANSWER_LIMIT_MS * 3;
  const answer = transport
    .request("POST /api/v1/devices/scan", { query: { connect: false }, limitMs })
    .finally(settled);
  await asked;
  await vi.advanceTimersByTimeAsync(limitMs - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(await answer).toEqual({ type: "unreachable" });
});

/** Listens, and lets a test wait for the next thing to happen. */
function recorder() {
  const happened: (string | number | undefined)[] = [];
  let wake = () => {};
  const add = (what: string | number | undefined) => {
    happened.push(what);
    wake();
  };
  const listener: ChannelListener<"ws/v1/machine/snapshot"> = {
    onOpen: () => add("open"),
    onClose: () => add("close"),
    onMessage: (message) => {
      expectTypeOf(message).toEqualTypeOf<MachineSnapshot>();
      add(message.groupTemperature);
    },
  };
  const next = async () => {
    while (happened.length === 0) await new Promise<void>((resolve) => (wake = resolve));
    return happened.shift();
  };
  return { listener, next };
}

test("a channel survives Decaid going away and coming back", async () => {
  const { listener, next } = recorder();
  transport.subscribe("ws/v1/machine/snapshot", listener);
  expect(await next()).toBe("open");
  expect(await next()).toBe(90);

  const port = Number(mock.host.split(":")[1]);
  await mock.close();
  expect(await next()).toBe("close");

  mock = await MockDecaid.start({ port });
  const { machine } = simulate(mock);
  machine.service.state.groupTemperature = celsius(50);
  await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS[0]);
  expect(await next()).toBe("open");
  expect(await next()).toBe(50);
});

test("a channel waits for a Decaid that isn't there yet", async () => {
  const port = Number(mock.host.split(":")[1]);
  await mock.close();
  // By the third try, two have been refused.
  const RealSocket = globalThis.WebSocket;
  let tries = 0;
  let isOver = false;
  const thirdTry = new Promise<void>((resolve) => {
    globalThis.WebSocket = class extends RealSocket {
      constructor(url: string | URL) {
        super(url);
        const wait = RETRY_AFTER_MS[tries];
        if (++tries === 3) resolve();
        // Once the channel has noticed too, it's time for the next try.
        this.addEventListener("close", () =>
          setImmediate(() => void (isOver || vi.advanceTimersByTimeAsync(wait ?? 5_000))),
        );
      }
    };
  });
  onTestFinished(() => {
    // Its last socket closes after the test, and mustn't move the next one's clock.
    isOver = true;
    globalThis.WebSocket = RealSocket;
  });

  const { listener, next } = recorder();
  transport.subscribe("ws/v1/machine/snapshot", listener);
  await thirdTry;
  mock = await MockDecaid.start({ port });
  simulate(mock);
  expect(await next()).toBe("open");
});

test("a channel stays open, and picks up again, when it's the machine that goes away", async () => {
  const { listener, next } = recorder();
  transport.subscribe("ws/v1/machine/snapshot", listener);
  await next();
  await next();
  decaid.machine.service.state.connected = false;
  mock.advance(seconds(60));
  decaid.machine.service.state.connected = true;
  mock.advance(seconds(1));
  expect(typeof (await next())).toBe("number");
});

test("closing it stops its channels, and gives up on its requests", async () => {
  const { listener, next } = recorder();
  transport.subscribe("ws/v1/machine/snapshot", listener);
  await next();
  await next();
  decaid.machine.use(() => ({ onReply: () => silence() }));
  const waiting = transport.request(STATE);
  transport.close();
  expect(await waiting).toEqual({ type: "unreachable" });
  expect(await transport.request(STATE)).toEqual({ type: "unreachable" });
  expect(() => transport.subscribe("ws/v1/machine/snapshot", listener)).toThrow("closed");
});

test("what Decaid doesn't have doesn't compile", () => {
  const wrong = () => {
    // @ts-expect-error There's no such route.
    void transport.request("GET /api/v1/machine/stat");
    // @ts-expect-error It needs to know which state.
    void transport.request("PUT /api/v1/machine/state/{newState}");
    // @ts-expect-error That's not the name in its path.
    void transport.request("PUT /api/v1/machine/state/{newState}", { params: { state: "idle" } });
    // @ts-expect-error It needs a body.
    void transport.request("POST /api/v1/machine/shotSettings");
    // @ts-expect-error It doesn't take one.
    void transport.request(STATE, { body: {} });
    // @ts-expect-error That's a channel that doesn't say which sensor.
    transport.subscribe("ws/v1/sensors/{id}/snapshot", { onMessage() {} });
    // @ts-expect-error Nothing can be sent to this one.
    transport.subscribe("ws/v1/machine/snapshot", { onMessage() {} }).send({});
  };
  expect(wrong).toBeTypeOf("function");
  // It takes a file, which the transport doesn't.
  expectTypeOf<"POST /api/v1/machine/firmware">().not.toExtend<Route>();
  expectTypeOf<typeof STATE>().toExtend<Route>();
});
