// When the Station asks, and what it makes of the answers. The test gives those itself, whenever it wants to.

import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import type { ChannelListener } from "../decaid/channel.ts";
import type { Answer } from "../decaid/request.ts";
import type { Transport } from "../decaid/transport.ts";
import { ASK_AGAIN_MS } from "./machine.ts";
import { ASK_MODE_EVERY_MS, createStation, type Station } from "./station.ts";

type AnyAnswer = Answer<"GET /api/v1/settings"> | Answer<"GET /api/v1/machine/capabilities">;
interface Question {
  readonly route: string;
  readonly answer: (answer: AnyAnswer) => Promise<void>;
}

/** Everything that was asked and hasn't been answered yet. */
let questions: Question[];
let decaid: ChannelListener<"ws/v1/devices">;
const closeChannel = vi.fn<() => void>();
let station: Station;

beforeEach(() => {
  vi.useFakeTimers();
  questions = [];
  closeChannel.mockClear();
  const transport = {
    request: (route: string) =>
      new Promise<AnyAnswer>((resolve) => {
        const question: Question = {
          route,
          async answer(answer) {
            questions = questions.filter((each) => each !== question);
            resolve(answer);
            await settle();
          },
        };
        questions.push(question);
      }),
    subscribe(_: string, listener: ChannelListener<"ws/v1/devices">) {
      decaid = listener;
      return { send: () => true, close: closeChannel };
    },
    close() {},
  };
  station = createStation(transport as unknown as Transport);
});
afterEach(() => {
  station.close();
  vi.useRealTimers();
});

/** Lets everything happen that doesn't need time to pass. */
const settle = () => vi.advanceTimersByTimeAsync(0);
/** The only thing that's being asked. */
function question(): Question {
  const [only, another] = questions;
  if (!only || another) throw new Error(`Expected one question, not ${questions.length}.`);
  return only;
}
const mode = (gatewayMode: "tracking" | "full" | "disabled") => ({ type: "ok", body: { gatewayMode } }) as const;
const noAnswer = { type: "unreachable" } as const;
async function connect() {
  decaid.onOpen?.();
  await question().answer(mode("tracking"));
}
async function sendMachine(id: string, state: "connected" | "disconnected" = "connected") {
  decaid.onMessage({ timestamp: "", scanning: false, devices: [{ id, name: id, type: "machine", state }] });
  await settle();
}

test("asks for the mode every now and then", async () => {
  await connect();
  expect(station.connection.type).toBe("ready");
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS - 1);
  expect(questions).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  await question().answer(mode("full"));
  expect(station.connection).toMatchObject({ type: "wrongMode", mode: "full" });
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await question().answer(mode("disabled"));
  expect(station.connection).toMatchObject({ type: "wrongMode", mode: "disabled" });
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await question().answer(mode("tracking"));
  expect(station.connection.type).toBe("ready");
});

test.for([
  noAnswer,
  { type: "refused", status: 500, reason: "busy" },
  { type: "unreadable" },
  { type: "ok", body: undefined },
  { type: "ok", body: {} },
] as const)("asks for the mode again soon after %o, and nothing changes meanwhile", async (bad) => {
  decaid.onOpen?.();
  await question().answer(bad);
  expect(station.connection.type).toBe("connecting");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  await question().answer(mode("tracking"));
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await question().answer(bad);
  expect(station.connection.type).toBe("ready");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(question().route).toBe("GET /api/v1/settings");
});

test("asks for the mode when Ritual is back on screen, but not when it leaves, or without a connection", async () => {
  const visibility = vi.spyOn(document, "visibilityState", "get");
  onTestFinished(() => visibility.mockRestore());
  const change = (state: DocumentVisibilityState) => {
    visibility.mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  };
  change("visible");
  expect(questions).toEqual([]);
  await connect();
  change("hidden");
  expect(questions).toEqual([]);
  change("visible");
  await question().answer(mode("full"));
  expect(station.connection.type).toBe("wrongMode");
  // Instead of the one that was due, not as well.
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  expect(question().route).toBe("GET /api/v1/settings");
});

test("an old answer about the mode doesn't count", async () => {
  await connect();
  document.dispatchEvent(new Event("visibilitychange"));
  document.dispatchEvent(new Event("visibilitychange"));
  const [first, second] = questions;
  await second?.answer(mode("tracking"));
  await first?.answer(mode("full"));
  expect(station.connection.type).toBe("ready");
});

test("an answer that comes after the connection is lost doesn't count", async () => {
  decaid.onOpen?.();
  const late = question();
  decaid.onClose?.();
  await late.answer(mode("tracking"));
  expect(station.connection.type).toBe("lost");
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  expect(questions).toEqual([]);
});

test("losing the connection while switching isn't a success", async () => {
  decaid.onOpen?.();
  await question().answer(mode("full"));
  const { connection } = station;
  if (connection.type !== "wrongMode") throw new Error("It's in the wrong mode.");
  const result = connection.switchToTracking();
  const post = question();
  decaid.onClose?.();
  await post.answer({ type: "ok", body: undefined });
  expect(await result).toEqual({ type: "unconfirmed" });
  expect(questions).toEqual([]);
});

test("a machine is asked for its capabilities until it answers", async () => {
  await connect();
  await sendMachine("one");
  const bad = [noAnswer, { type: "ok", body: undefined }, { type: "ok", body: {} }] as AnyAnswer[];
  for (const answer of bad) {
    await question().answer(answer);
    expect(station.machine?.capabilities).toBeUndefined();
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  }
  await question().answer({ type: "ok", body: { capabilities: ["preheat"] } });
  expect(station.machine?.capabilities).toEqual(new Set(["preheat"]));
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(questions).toEqual([]);
});

test("an answer about the machine before this one doesn't count", async () => {
  await connect();
  await sendMachine("one");
  const one = station.machine;
  const late = question();
  await sendMachine("two");
  await late.answer({ type: "ok", body: { capabilities: ["cupWarmer"] } });
  await question().answer({ type: "ok", body: { capabilities: [] } });
  expect(station.machine).toMatchObject({ id: "two", capabilities: new Set() });
  expect(one?.capabilities).toBeUndefined();

  // Nor is a machine that's gone asked again.
  await sendMachine("three");
  await question().answer(noAnswer);
  await sendMachine("three", "disconnected");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(questions).toEqual([]);
  expect(station.machine).toBeUndefined();
});

test("the same machine in another message stays the same one", async () => {
  await connect();
  await sendMachine("one");
  const { machine } = station;
  await question().answer({ type: "ok", body: { capabilities: [] } });
  await sendMachine("one");
  expect(station.machine).toBe(machine);
  expect(questions).toEqual([]);
});

test("after a lost connection, even the same machine is a new one, and is asked again", async () => {
  await connect();
  await sendMachine("one");
  await question().answer({ type: "ok", body: { capabilities: [] } });
  const { machine } = station;
  decaid.onClose?.();
  await connect();
  // Until Decaid has sent its list again, we don't know what's there.
  expect(station.machine).toBeUndefined();
  expect(station.devices).toEqual([]);
  await sendMachine("one");
  expect(station.machine).not.toBe(machine);
  expect(question().route).toBe("GET /api/v1/machine/capabilities");
});

test("the answer to a command, or an error, isn't a list of devices", async () => {
  await connect();
  await sendMachine("one");
  decaid.onMessage({ error: "Invalid JSON" } as never);
  await settle();
  expect(station.machine?.id).toBe("one");
});

test("closing it stops everything", async () => {
  await connect();
  await sendMachine("one");
  await question().answer(noAnswer);
  const remove = vi.spyOn(document, "removeEventListener");
  onTestFinished(() => remove.mockRestore());
  station.close();
  expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  expect(closeChannel).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(questions).toEqual([]);
});
