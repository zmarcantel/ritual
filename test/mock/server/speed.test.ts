// @vitest-environment node

import { once } from "node:events";
import { afterEach, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { TICK } from "./clock.ts";
import { send } from "../faults/outcome.ts";
import { MockDecaid } from "./server.ts";
import type { Service } from "./service.ts";
import { toText } from "./text.ts";
import { millis, seconds } from "./units.ts";

type Channels = "ws/v1/machine/snapshot" | "ws/v1/scale/snapshot";
const SHOT = seconds(30);

/** A 30-second shot: the machine reports on each tick, and the scale on every other one, 150 ms late. */
async function shot(pass: (mock: MockDecaid) => Promise<void>) {
  const mock = await MockDecaid.start();
  const state = { pressure: 0, weight: 0 };
  const machine: Service<never, Channels> = {
    state,
    routes: {},
    channels: { "ws/v1/machine/snapshot": {}, "ws/v1/scale/snapshot": {} },
    tick: (now) => {
      state.pressure = 9 * Math.sin((Math.PI * now) / SHOT);
      state.weight += state.pressure / 50;
    },
    emit: (now, publish) => {
      const { timestamp } = mock.clock;
      publish("ws/v1/machine/snapshot", { timestamp, pressure: state.pressure });
      if (now % 200 === 0) publish("ws/v1/scale/snapshot", { timestamp, weight: state.weight });
    },
  };
  mock.add(machine).use(() => ({
    onPush: (push) => send(push, push.channel === "ws/v1/scale/snapshot" ? { delay: millis(150) } : {}),
  }));

  const listen = async (channel: Channels) => {
    const socket = new WebSocket(`ws://${mock.host}/${channel}`);
    const messages: string[] = [];
    socket.on("message", (data) => messages.push(toText(data)));
    await once(socket, "open");
    return { socket, messages };
  };
  const listeners = [await listen("ws/v1/machine/snapshot"), await listen("ws/v1/scale/snapshot")];

  await pass(mock);
  for (const { socket } of listeners) {
    socket.ping();
    await once(socket, "pong");
  }
  await mock.close();
  return listeners.map(({ messages }) => messages);
}

const atOnce = () => shot(async (mock) => mock.advance(SHOT));

/** Lets the shot run by itself, on a pretend real clock that only moves when it's told to. */
const atSpeed = (speed: number) =>
  shot(async (mock) => {
    // Everything but what `run` tells the time by stays real, because the network needs it.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const stop = mock.run(speed);
    const length = SHOT / speed;
    await vi.advanceTimersByTimeAsync(length - 1);
    expect(mock.clock.now).toBe(SHOT - TICK);
    await vi.advanceTimersByTimeAsync(1);
    expect(mock.clock.now).toBe(SHOT);
    stop();
    vi.useRealTimers();
  });
afterEach(() => {
  vi.useRealTimers();
});

/** Lets the shot run by itself, on the computer's own clock, and says how long it took. */
async function inRealTime() {
  let took = 0;
  const messages = await shot(async (mock) => {
    const { promise: finished, resolve } = Promise.withResolvers<void>();
    // oxlint-disable-next-line no-restricted-properties -- how long it really takes is what's being tested
    const start = performance.now();
    const stop = mock.run();
    mock.clock.after(SHOT, () => {
      stop();
      // The last tick is due at the same moment, just after this.
      setImmediate(resolve);
    });
    await finished;
    // oxlint-disable-next-line no-restricted-properties -- as above
    took = performance.now() - start;
  });
  return { took, messages };
}

test("a shot sends exactly the same messages at 1 ms a tick, at 100 ms a tick, and all at once", async () => {
  const expected = await atOnce();
  expect(expected.map((messages) => messages.length)).toEqual([300, 149]);

  expect(await atSpeed(100)).toEqual(expected);
  expect(await atSpeed(1)).toEqual(expected);
});

// The tests above rely on a pretend clock. This shows that it's a fair one. A slow computer can only take longer.
test("a shot on the computer's own clock takes 30 seconds, and sends the same messages", { tags: "long" }, async () => {
  const { took, messages } = await inRealTime();
  expect(messages).toEqual(await atOnce());
  expect(took).toBeGreaterThan(29_000);
});
