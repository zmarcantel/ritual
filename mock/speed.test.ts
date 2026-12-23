// @vitest-environment node

import { once } from "node:events";
import { expect, test } from "vitest";
import { WebSocket } from "ws";
import { value } from "./outcome.ts";
import { MockDecaid } from "./server.ts";
import type { Service } from "./service.ts";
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
  mock.add(machine, {
    onSend: (message) =>
      message.type === "push" && message.channel === "ws/v1/scale/snapshot"
        ? value(message, { delay: millis(150) })
        : value(message),
  });

  const listen = async (channel: Channels) => {
    const socket = new WebSocket(`ws://${mock.host}/${channel}`);
    const messages: string[] = [];
    socket.on("message", (data) => messages.push(String(data)));
    await once(socket, "open");
    return { socket, messages };
  };
  const listeners = [await listen("ws/v1/machine/snapshot"), await listen("ws/v1/scale/snapshot")];

  const start = performance.now();
  await pass(mock);
  const took = performance.now() - start;
  for (const { socket } of listeners) {
    socket.ping();
    await once(socket, "pong");
  }
  await mock.close();
  return { took, messages: listeners.map(({ messages }) => messages) };
}

const atOnce = () => shot(async (mock) => mock.advance(SHOT));
const atSpeed = (speed: number) =>
  shot(
    (mock) =>
      new Promise((resolve) => {
        const stop = mock.run(speed);
        mock.clock.after(SHOT, () => {
          stop();
          // The last tick is due at the same moment, just after this.
          setImmediate(resolve);
        });
      }),
  );

test("a shot sends exactly the same messages at 1 ms a tick as all at once", async () => {
  const expected = await atOnce();
  expect(expected.messages.map((messages) => messages.length)).toEqual([300, 149]);

  const { messages, took } = await atSpeed(100);
  expect(messages).toEqual(expected.messages);
  expect(took).toBeGreaterThan(250);
});

// Takes the full 30 seconds, so only CI runs it. `CI=1 npm test` does too.
test.runIf(process.env.CI)(
  "a shot sends exactly the same messages at 1 ms a tick as at 100 ms a tick, which is real time",
  { timeout: 60_000 },
  async () => {
    const [fast, real] = await Promise.all([atSpeed(100), atSpeed(1)]);
    expect(fast.messages).toEqual(real.messages);
    expect(real.took).toBeGreaterThan(29_000);
    expect(fast.took).toBeLessThan(real.took / 10);
  },
);
