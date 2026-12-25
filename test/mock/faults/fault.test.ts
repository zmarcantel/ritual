// @vitest-environment node

import { once } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { atRandom, inTurn, type Fault } from "./fault.ts";
import { answer, disconnect, raw, send, silence, tampered, type PushOutcome } from "./outcome.ts";
import { MockDecaid } from "../server/server.ts";
import type { Push, Service } from "../server/service.ts";
import { toText } from "../server/text.ts";
import { millis, seconds, type Millis } from "../server/units.ts";

type R = "GET /api/v1/machine/state";
type C = "ws/v1/scale/snapshot";
type ScaleFault = Fault<R, C>;

/** A scale whose weight goes up by 1 g on each tick. Its route isn't a scale's, but it's a simple one. */
class TestScale implements Service<R, C> {
  readonly state = { weight: 0 };
  readonly routes: Service<R, C>["routes"] = { [STATE]: () => ({ status: 200, body: { flow: this.state.weight } }) };
  readonly channels: Service<R, C>["channels"] = { [WEIGHT]: {} };
  tick() {
    this.state.weight++;
  }
  emit: Service<R, C>["emit"] = (_, publish) => publish(WEIGHT, { weight: this.state.weight });
}
const STATE = "GET /api/v1/machine/state";
const WEIGHT = "ws/v1/scale/snapshot";

let mock: MockDecaid;
let scale: ReturnType<typeof addScale>;
const addScale = () => mock.add(new TestScale());
beforeEach(async () => {
  mock = await MockDecaid.start();
  scale = addScale();
});
afterEach(() => mock.close());

async function listen() {
  const socket = new WebSocket(`ws://${mock.host}/${WEIGHT}`);
  const received: string[] = [];
  socket.on("message", (data) => received.push(toText(data)));
  await once(socket, "open");
  return {
    /** What's been received, once everything sent so far has arrived. */
    received: async () => {
      socket.ping();
      await once(socket, "pong");
      return received.splice(0);
    },
  };
}
/** What a new listener gets in this many ticks. */
async function after(ticks: number): Promise<string[]> {
  const { received } = await listen();
  mock.advance(millis(ticks * 100));
  return received();
}
const weights = (...values: number[]) => values.map((weight) => JSON.stringify({ weight }));

/** Every third message is null. */
class NullEveryThird implements ScaleFault {
  #sent = 0;

  onPush(push: Push<C>): PushOutcome<Push<C>> {
    this.#sent++;
    return this.#sent % 3 === 0 ? tampered(() => null) : send(push);
  }
}

/** After 300 ms, the weight sticks at 12 g. */
class StuckWeight implements ScaleFault {
  readonly #scale: TestScale;

  constructor(scale: TestScale) {
    this.#scale = scale;
  }

  onTick(now: Millis): undefined {
    if (now >= 300) this.#scale.state.weight = 12;
  }
}

test("a fault can keep count of its own", async () => {
  scale.use(() => new NullEveryThird());
  expect(await after(4)).toEqual([...weights(1, 2), "null", ...weights(4)]);
});

test("a fault can change the service, for everything that uses it", async () => {
  scale.use((service) => new StuckWeight(service));
  expect(await after(4)).toEqual(weights(1, 2, 12, 12));
  const response = await fetch(`http://${mock.host}/api/v1/machine/state`);
  expect(await response.json()).toEqual({ flow: 12 });
});

test("each fault is given what the one before it returned", async () => {
  scale.use(() => ({ onPush: (push) => send({ channel: push.channel, body: { weight: 5 } }) }));
  scale.use(() => ({ onPush: ({ channel, body }) => send({ channel, body: { ...body, battery: 50 } }) }));
  expect(await after(1)).toEqual([`{"weight":5,"battery":50}`]);
});

test("what an earlier fault asked for still counts: delays add up, and copies multiply", async () => {
  scale.use(() => ({ onPush: (push) => send(push, { delay: millis(100), copies: 2 }) }));
  scale.use(() => ({ onPush: (push) => send(push, { delay: millis(50), copies: 2 }) }));
  scale.use(() => ({ onPush: () => tampered(() => null) }));
  const { received } = await listen();
  mock.advance(millis(249));
  expect(await received()).toEqual([]);
  mock.advance(millis(1));
  expect(await received()).toEqual(["null", "null", "null", "null"]);
});

// If the mock closes before it has answered, the request fails.
test.for([
  [999, "no answer"],
  [1_000, "null"],
] as const)("a request's answer can be both late and tampered with: after %i ms, %s", async ([wait, expected]) => {
  const { promise: asked, resolve } = Promise.withResolvers<void>();
  scale.use(() => ({ onReply: (reply) => answer(reply, { delay: seconds(1) }) }));
  scale.use(() => ({
    onReply: () => {
      setImmediate(resolve);
      return tampered(() => null);
    },
  }));
  const response = fetch(`http://${mock.host}/api/v1/machine/state`).then(
    (reply) => reply.text(),
    () => "no answer",
  );
  await asked;
  mock.advance(millis(wait));
  await mock.close();
  expect(await response).toBe(expected);
  mock = await MockDecaid.start();
});

test("every fault's `onTick` runs", () => {
  const ticks: string[] = [];
  scale.use(() => ({ onTick: () => void ticks.push("first") }));
  scale.use(() => ({ onTick: () => void ticks.push("second") }));
  mock.advance(millis(100));
  expect(ticks).toEqual(["first", "second"]);
});

test("a fault that doesn't return a valid message is the last to run", async () => {
  const next = vi.fn<(push: Push<C>) => PushOutcome<Push<C>>>((push) => send(push));
  scale.use(() => inTurn({ onPush: () => raw("{oops") }, { onPush: () => silence() }, {}));
  scale.use(() => ({ onPush: next }));
  expect(await after(3)).toEqual(["{oops", ...weights(3)]);
  expect(next).toHaveBeenCalledOnce();
});

test("tampering is given the message as the faults before it left it, and can't change the service", async () => {
  scale.use((service) => ({ onPush: (push) => send({ channel: push.channel, body: service.state }) }));
  scale.use(() => ({
    onPush: () =>
      tampered((body) => {
        (body as { weight: unknown }).weight = "heavy";
        return body;
      }),
  }));
  expect(await after(1)).toEqual([`{"weight":"heavy"}`]);
  expect(scale.service.state.weight).toBe(1);
});

test("removing a fault stops it, but doesn't repair what it changed", async () => {
  const remove = scale.use((service) => new StuckWeight(service));
  expect(await after(3)).toEqual(weights(1, 2, 12));
  remove();
  expect(await after(1)).toEqual(weights(13));
});

test("messages can arrive in the wrong order", async () => {
  scale.use(() => inTurn({ onPush: (push) => send(push, { delay: millis(150) }) }, {}));
  expect(await after(4)).toEqual(weights(2, 1, 4));
});

test("a listener can be refused, and let in when it tries again", async () => {
  scale.use(() => inTurn({ onConnect: () => disconnect() }, {}));
  await expect(listen()).rejects.toThrow("socket hang up");
  expect(await after(1)).toEqual(weights(1));
});

test("`inTurn` starts again after the last, with separate turns for ticks and messages", async () => {
  const ticks: string[] = [];
  const named = (name: string): ScaleFault => ({
    onTick: () => void ticks.push(name),
    onPush: (push) => (name === "b" ? tampered(() => name) : send(push)),
  });
  scale.use(() => inTurn(named("a"), named("b")));
  // Neither of these takes a message's turn.
  const { received } = await listen();
  await fetch(`http://${mock.host}/api/v1/machine/state`);
  mock.advance(millis(400));
  expect(await received()).toEqual([...weights(1), `"b"`, ...weights(3), `"b"`]);
  expect(ticks).toEqual(["a", "b", "a", "b"]);
});

test("`atRandom` picks the same faults for the same seed, and prints it", async () => {
  const print = vi.spyOn(console, "info").mockImplementation(() => {});
  const run = async (seed: number) => {
    await mock.close();
    mock = await MockDecaid.start();
    addScale().use(() => atRandom(seed, {}, { onPush: () => tampered(() => null) }));
    return after(100);
  };
  const first = await run(7);
  expect(await run(7)).toEqual(first);
  expect(await run(8)).not.toEqual(first);
  expect(print).toHaveBeenCalledWith("atRandom's seed is 7.");

  // Neither is left out, or picked nearly every time.
  const nulls = first.filter((message) => message === "null").length;
  expect(nulls).toBeGreaterThan(25);
  expect(nulls).toBeLessThan(75);
});

test("a tick has no message to tamper with", () => {
  // @ts-expect-error -- `tampered` needs one
  const wrong: ScaleFault = { onTick: () => tampered(() => null) };
  expect(wrong).toBeDefined();
});
