// When it connects again, on a clock that the test moves. transport.test.ts has the rest, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CONNECT_LIMIT_MS, openChannel, RETRY_AFTER_MS, type ChannelListener } from "./channel.ts";
import { createTransport } from "./transport.ts";

/** A socket that only does what a test says. */
class FakeSocket extends EventTarget {
  static readonly OPEN = 1;
  static made: FakeSocket[] = [];
  readyState = 0;
  readonly close = vi.fn<() => void>();
  readonly send = vi.fn<(text: string) => void>();

  constructor(readonly url: string) {
    super();
    FakeSocket.made.push(this);
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }
  drop() {
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
  say(data: string) {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}
const made = () => FakeSocket.made.length;
const latest = () => FakeSocket.made.at(-1)!;

beforeEach(() => {
  FakeSocket.made = [];
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Devices = ChannelListener<"ws/v1/devices">;
function listen() {
  const listener = {
    onMessage: vi.fn<Devices["onMessage"]>(),
    onOpen: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
  };
  return { listener, channel: openChannel<"ws/v1/devices">("ws://decaid/ws/v1/devices", listener) };
}
/** How long it takes until it tries again, on the test's clock. */
function untilRetry(): number {
  const before = made();
  let waited = 0;
  for (; made() === before; waited++) vi.advanceTimersByTime(1);
  return waited;
}

test("tries again quickly at first, then less often, and never gives up", () => {
  listen();
  for (const delay of [...RETRY_AFTER_MS, 5_000, 5_000, 5_000]) {
    latest().drop();
    expect(untilRetry()).toBe(delay);
  }
});

test("only a connection that lasts makes it quick again", () => {
  listen();
  latest().drop();
  expect(untilRetry()).toBe(250);
  latest().open();
  vi.advanceTimersByTime(4_999);
  latest().drop();
  expect(untilRetry()).toBe(500);

  latest().open();
  vi.advanceTimersByTime(5_000);
  latest().drop();
  expect(untilRetry()).toBe(250);
});

test("gives up on a connection that takes too long, and tries again", () => {
  const { listener } = listen();
  const slow = latest();
  vi.advanceTimersByTime(CONNECT_LIMIT_MS);
  expect(slow.close).toHaveBeenCalledOnce();
  expect(untilRetry()).toBe(250);

  // The browser may only say so later, or it may still connect. Neither matters any more.
  slow.open();
  slow.say("{}");
  slow.drop();
  vi.advanceTimersByTime(CONNECT_LIMIT_MS - 1);
  expect(made()).toBe(2);
  expect(listener.onOpen).not.toHaveBeenCalled();
  expect(listener.onMessage).not.toHaveBeenCalled();
});

test("a silent channel is left alone, however long it takes", () => {
  listen();
  latest().open();
  vi.advanceTimersByTime(60 * 60_000);
  expect(made()).toBe(1);
});

test("says that it's gone once, not on every try", () => {
  const { listener } = listen();
  latest().drop();
  expect(listener.onClose).not.toHaveBeenCalled();
  vi.advanceTimersByTime(250);
  latest().open();
  latest().drop();
  vi.advanceTimersByTime(500);
  latest().drop();
  expect(listener.onOpen).toHaveBeenCalledOnce();
  expect(listener.onClose).toHaveBeenCalledOnce();
});

test("a listener that fails when it's gone doesn't stop it from trying again", () => {
  const { listener } = listen();
  latest().open();
  listener.onClose.mockImplementation(() => {
    throw new Error("a bug in the listener");
  });
  // A browser reports it here, and carries on.
  const report = vi.fn<(event: ErrorEvent) => void>((event) => event.preventDefault());
  window.addEventListener("error", report, { once: true });
  latest().drop();
  expect(report).toHaveBeenCalledOnce();
  expect(untilRetry()).toBe(250);
});

test.for(["while connecting", "while open", "while waiting to try again"])("closed %s, it stays closed", (when) => {
  const { channel, listener } = listen();
  if (when !== "while connecting") latest().open();
  if (when === "while waiting to try again") latest().drop();
  const closedBefore = listener.onClose.mock.calls.length;
  channel.close();
  latest().say("{}");
  latest().drop();
  vi.advanceTimersByTime(60_000);
  expect(made()).toBe(1);
  expect(latest().close).toHaveBeenCalled();
  expect(listener.onMessage).not.toHaveBeenCalled();
  expect(listener.onClose).toHaveBeenCalledTimes(closedBefore);
});

test("says whether a command could be sent", () => {
  const { channel } = listen();
  expect(channel.send({ command: "scan" })).toBe(false);
  latest().open();
  expect(channel.send({ command: "scan" })).toBe(true);
  expect(latest().send).toHaveBeenCalledExactlyOnceWith('{"command":"scan"}');
  latest().drop();
  expect(channel.send({ command: "scan" })).toBe(false);
});

test.for(["", "not JSON", "null", "[]", "7"])("skips a message that says %j, and carries on", (text) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { listener } = listen();
  latest().open();
  latest().say(text);
  expect(listener.onMessage).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledOnce();
  latest().say('{"scanning":true}');
  expect(listener.onMessage).toHaveBeenCalledExactlyOnceWith({ scanning: true });
});

test("the transport closes one channel when asked, and the rest when it's closed itself", () => {
  const transport = createTransport({ http: "http://decaid", ws: "ws://decaid" });
  const listener = { onMessage() {} };
  transport.subscribe("ws/v1/devices", listener).close();
  transport.subscribe("ws/v1/scales/{id}/snapshot", listener, { params: { id: "a b" } });
  const [first, second] = FakeSocket.made;
  expect(first?.close).toHaveBeenCalledOnce();
  expect(second?.url).toBe("ws://decaid/ws/v1/scales/a%20b/snapshot");
  expect(second?.close).not.toHaveBeenCalled();
  transport.close();
  expect(first?.close).toHaveBeenCalledOnce();
  expect(second?.close).toHaveBeenCalledOnce();
});
