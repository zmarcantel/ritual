// When the Station asks, and what it makes of the answers.

import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { ScriptedTransport, settle } from "../../test/scripted-transport.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";
import { CONFIRM_WITHIN_MS } from "./live.ts";
import { ASK_MODE_EVERY_MS, createStation, type Station } from "./station.ts";

const MODE = "GET /api/v1/settings";
const SWITCH = "POST /api/v1/settings";
const CAPABILITIES = "GET /api/v1/machine/capabilities";
const SENSORS = "GET /api/v1/sensors";
const RECORDS = "GET /api/v1/grinders";
const DEVICES = "ws/v1/devices";

let decaid: ScriptedTransport;
let station: Station;
beforeEach(() => {
  vi.useFakeTimers();
  decaid = new ScriptedTransport();
  station = createStation(decaid);
});
afterEach(() => {
  station.close();
  vi.useRealTimers();
});

const mode = (gatewayMode: "tracking" | "full" | "disabled") => ({ type: "ok", body: { gatewayMode } }) as const;
const noAnswer = { type: "unreachable" } as const;
async function connect() {
  await decaid.open(DEVICES);
  await decaid.answer(MODE, mode("tracking"));
}
const sendMachine = (id: string, state: "connected" | "disconnected" = "connected") =>
  decaid.send(DEVICES, { timestamp: "", scanning: false, devices: [{ id, name: id, type: "machine", state }] });

test("a device that Decaid says it connected to, but never lists as connected, isn't back", async () => {
  await connect();
  await sendMachine("one", "disconnected");
  const { id } = station.devices[0]!;
  const settled = vi.fn<() => void>();
  const result = station.reconnect(id).finally(settled);
  const found = { id: "one", name: "one", type: "machine", state: "disconnected", available: true } as const;
  await decaid.answer("POST /api/v1/devices/scan", { type: "ok", body: [found] });
  await decaid.answer("PUT /api/v1/devices/connect", { type: "ok", body: undefined });
  await vi.advanceTimersByTimeAsync(CONFIRM_WITHIN_MS - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toEqual({ type: "unconfirmed" });
});

test("asks for the mode every now and then", async () => {
  await connect();
  expect(station.connection.type).toBe("ready");
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS - 1);
  expect(decaid.asking(MODE)).toBe(0);
  await vi.advanceTimersByTimeAsync(1);
  await decaid.answer(MODE, mode("full"));
  expect(station.connection).toMatchObject({ type: "wrongMode", mode: "full" });
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("disabled"));
  expect(station.connection).toMatchObject({ type: "wrongMode", mode: "disabled" });
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("tracking"));
  expect(station.connection.type).toBe("ready");
});

test.for([
  noAnswer,
  { type: "refused", status: 500, reason: "busy" },
  { type: "unreadable" },
  { type: "ok", body: undefined },
  { type: "ok", body: {} },
] as const)("asks for the mode again soon after %o, and nothing changes meanwhile", async (bad) => {
  await decaid.open(DEVICES);
  await decaid.answer(MODE, bad);
  expect(station.connection.type).toBe("connecting");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  await decaid.answer(MODE, mode("tracking"));
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, bad);
  expect(station.connection.type).toBe("ready");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(decaid.asking(MODE)).toBe(1);
});

test("asks for the mode when Ritual is back on screen, but not when it leaves, or without a connection", async () => {
  const visibility = vi.spyOn(document, "visibilityState", "get");
  onTestFinished(() => visibility.mockRestore());
  const change = (state: DocumentVisibilityState) => {
    visibility.mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  };
  change("visible");
  expect(decaid.asking(MODE)).toBe(0);
  await connect();
  change("hidden");
  expect(decaid.asking(MODE)).toBe(0);
  change("visible");
  await decaid.answer(MODE, mode("full"));
  expect(station.connection.type).toBe("wrongMode");
  // Instead of the one that was due, not as well.
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  expect(decaid.asking(MODE)).toBe(1);
});

test("an old answer about the mode doesn't count", async () => {
  await connect();
  document.dispatchEvent(new Event("visibilitychange"));
  document.dispatchEvent(new Event("visibilitychange"));
  await decaid.answer(MODE, mode("full"));
  expect(station.connection.type).toBe("ready");
  await decaid.answer(MODE, mode("tracking"));
  expect(station.connection.type).toBe("ready");
  // Nor does it make the Station ask twice as often.
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  expect(decaid.asking(MODE)).toBe(1);
});

test("an answer that comes after the connection is lost doesn't count", async () => {
  await decaid.open(DEVICES);
  await decaid.lose(DEVICES);
  await decaid.answer(MODE, mode("tracking"));
  expect(station.connection.type).toBe("lost");
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  expect(decaid.asking(MODE)).toBe(0);
});

test("losing the connection while switching isn't a success", async () => {
  await decaid.open(DEVICES);
  await decaid.answer(MODE, mode("full"));
  const { connection } = station;
  if (connection.type !== "wrongMode") throw new Error("It's in the wrong mode.");
  const result = connection.switchToTracking();
  await decaid.lose(DEVICES);
  await decaid.answer(SWITCH, { type: "ok", body: undefined });
  expect(await result).toEqual({ type: "unconfirmed" });
  expect(decaid.asking(MODE)).toBe(0);
});

test("an answer about the machine before this one doesn't count", async () => {
  await connect();
  await sendMachine("one");
  const one = station.machine;
  await sendMachine("two");
  await decaid.answer(CAPABILITIES, { type: "ok", body: { capabilities: ["cupWarmer"] } });
  await decaid.answer(CAPABILITIES, { type: "ok", body: { capabilities: [] } });
  expect(station.machine?.id).toBe("two");
  expect(station.machine?.capabilities).toEqual(new Set());
  expect(one?.capabilities).toBeUndefined();

  // Nor is a machine that's gone asked again, or listened to.
  await sendMachine("three");
  await decaid.answer(CAPABILITIES, noAnswer);
  await sendMachine("three", "disconnected");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(decaid.asking(CAPABILITIES)).toBe(0);
  expect(decaid.channels.filter((channel) => channel.startsWith("ws/v1/machine"))).toEqual([]);
  expect(station.machine).toBeUndefined();
});

test("the same machine in another message stays the same one", async () => {
  await connect();
  await sendMachine("one");
  const { machine } = station;
  await decaid.answer(CAPABILITIES, { type: "ok", body: { capabilities: [] } });
  await sendMachine("one");
  expect(station.machine).toBe(machine);
  expect(decaid.asking(CAPABILITIES)).toBe(0);
});

test("after a lost connection, even the same machine is a new one, and is asked again", async () => {
  await connect();
  await sendMachine("one");
  await decaid.answer(CAPABILITIES, { type: "ok", body: { capabilities: [] } });
  const { machine } = station;
  await decaid.lose(DEVICES);
  await connect();
  // Until Decaid has sent its list again, we don't know what's there.
  expect(station.machine).toBeUndefined();
  expect(station.devices).toEqual([]);
  await sendMachine("one");
  expect(station.machine).not.toBe(machine);
  expect(decaid.asking(CAPABILITIES)).toBe(1);
});

test("only the scale that Decaid uses for shots is the scale, and it doesn't disturb the machine", async () => {
  await connect();
  await sendMachine("one");
  const { machine } = station;
  const send = (scales: { id: string; connectionRole?: "primary" | "auxiliary"; state?: "disconnected" }[]) =>
    decaid.send(DEVICES, {
      timestamp: "",
      scanning: false,
      devices: [
        { id: "one", name: "one", type: "machine", state: "connected" },
        ...scales.map((scale) => ({ name: scale.id, type: "scale", state: "connected", ...scale }) as const),
      ],
    });
  await send([{ id: "beans", connectionRole: "auxiliary" }]);
  expect(station.scale).toBeUndefined();
  await send([
    { id: "beans", connectionRole: "auxiliary" },
    { id: "cup", connectionRole: "primary" },
  ]);
  const cup = station.scale;
  expect(cup?.id).toBe("cup");
  // They change places.
  await send([
    { id: "beans", connectionRole: "primary" },
    { id: "cup", connectionRole: "auxiliary" },
  ]);
  expect(station.scale?.id).toBe("beans");
  await send([{ id: "beans", state: "disconnected" }]);
  expect(station.scale).toBeUndefined();
  expect(station.machine).toBe(machine);
});

test("the answer to a command, or an error, isn't a list of devices", async () => {
  await connect();
  await sendMachine("one");
  await decaid.send(DEVICES, { error: "Invalid JSON" } as never);
  expect(station.machine?.id).toBe("one");
});

test("in the wrong mode the devices are listed, but there's nothing to use them with", async () => {
  await decaid.open(DEVICES);
  await sendMachine("one");
  await decaid.send(DEVICES, {
    timestamp: "",
    scanning: false,
    devices: [{ id: "cup", name: "", type: "scale", state: "connected", connectionRole: "primary" }],
  });
  await decaid.answer(MODE, mode("full"));
  expect(station.scale).toBeUndefined();
  expect(station.devices.map(({ id }) => id)).toEqual(["cup"]);
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("tracking"));
  expect(station.scale?.id).toBe("cup");
});

test("closing it stops everything", async () => {
  await connect();
  await decaid.send(DEVICES, {
    timestamp: "",
    scanning: false,
    devices: [
      { id: "one", name: "", type: "machine", state: "connected" },
      { id: "cup", name: "", type: "scale", state: "connected", connectionRole: "primary" },
    ],
  });
  expect(decaid.channels).toContain("ws/v1/scale/snapshot");
  await decaid.answer(CAPABILITIES, noAnswer);
  const remove = vi.spyOn(document, "removeEventListener");
  onTestFinished(() => remove.mockRestore());
  station.close();
  expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  expect(decaid.channels).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  document.dispatchEvent(new Event("visibilitychange"));
  await settle();
  expect(decaid.asking(MODE)).toBe(0);
});

test("asks for sensors and grinder records when it's connected, and now and then, but only in tracking mode", async () => {
  await decaid.open(DEVICES);
  expect([decaid.asking(SENSORS), decaid.asking(RECORDS)]).toEqual([0, 0]);
  await decaid.answer(MODE, mode("tracking"));
  expect([decaid.asking(SENSORS), decaid.asking(RECORDS)]).toEqual([1, 1]);
  await sendMachine("one");
  expect([decaid.asking(SENSORS), decaid.asking(RECORDS)]).toEqual([2, 1]);
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("tracking"));
  expect([decaid.asking(SENSORS), decaid.asking(RECORDS)]).toEqual([3, 2]);
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("full"));
  expect([decaid.asking(SENSORS), decaid.asking(RECORDS)]).toEqual([3, 2]);
});

test("forgets the grinder records when the connection is lost, and an answer that's late", async () => {
  await connect();
  const time = "2026-01-01T08:00:00.000Z";
  const record = { archived: false, settingType: "numeric", createdAt: time, updatedAt: time } as const;
  const answer = (id: string) => decaid.answer(RECORDS, { type: "ok", body: [{ id, model: id, ...record }] });
  await answer("one");
  expect(station.grinder.records).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(ASK_MODE_EVERY_MS);
  await decaid.answer(MODE, mode("tracking"));
  await decaid.lose(DEVICES);
  await answer("late");
  await connect();
  expect(station.grinder.records).toEqual([]);
});
