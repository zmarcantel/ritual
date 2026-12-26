// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import { listen, request } from "./server/client.ts";
import { MockDecaid } from "./server/server.ts";
import { millis, seconds } from "./server/units.ts";
import {
  createCleaners,
  loadRecording,
  readRecording,
  startRecording,
  writeRecording,
  type Recording,
} from "./recording.ts";
import { simulate } from "./simulate.ts";

let mock: MockDecaid;
beforeEach(async () => {
  mock = await MockDecaid.start();
});
afterEach(() => mock.close());

const SNAPSHOT = "ws/v1/machine/snapshot";
const WATER = "ws/v1/machine/waterLevels";
const water = (at: number, currentLevel: number) =>
  ({ at, channel: WATER, message: { currentLevel, refillLevel: 5 } }) as const;
const recordingOf = (...messages: Recording["messages"]): Recording => ({ about: "", decaid: "0", messages });

/** Records another mock, by its own clock. */
async function record(act: (other: MockDecaid, decaid: ReturnType<typeof simulate>) => void): Promise<Recording> {
  const other = await MockDecaid.start();
  const decaid = simulate(other);
  const recording = await startRecording(other.host, () => other.clock.now);
  act(other, decaid);
  await recording.stop();
  await other.close();
  return recordingOf(...recording.messages);
}

test("what was recorded is replayed", async () => {
  const recording = await record((other, { machine }) => {
    machine.service.tapGroupHead("espresso");
    other.advance(seconds(3));
  });
  const snapshots = recording.messages.filter(({ channel }) => channel === SNAPSHOT).map(({ message }) => message);
  expect(snapshots.length).toBeGreaterThan(10);
  // Also through a file.
  mock.replay(readRecording(writeRecording(recording)));
  const { received } = await listen(mock, SNAPSHOT);
  mock.advance(seconds(10));
  expect(await received()).toEqual(snapshots);
});

test("a device's name and address aren't recorded, but which one it is stays clear", () => {
  const clean = createCleaners()["ws/v1/devices"];
  const lunar = { id: "AA:BB:CC:DD:EE:FF", name: "LUNAR-A1B2C3", type: "scale", state: "connected" };
  const other = { id: "11:22:33:44:55:66", name: "FELICITA", type: "scale", state: "discovered" };
  const machine = { id: "77:88:99:AA:BB:CC", name: "DE1-1234", type: "machine", state: "connected" };
  const status = { phase: "ready", foundScales: [lunar], error: { message: "LUNAR-A1B2C3 is gone" } };
  const list = (...devices: object[]) => ({ timestamp: "t", scanning: false, connectionStatus: status, devices });
  expect(clean(list(lunar, machine, other))).toEqual({
    timestamp: "t",
    scanning: false,
    devices: [
      { id: "scale 1", name: "scale 1", type: "scale", state: "connected" },
      { id: "machine 1", name: "machine 1", type: "machine", state: "connected" },
      { id: "scale 2", name: "scale 2", type: "scale", state: "discovered" },
    ],
  });
  // In another order, and with one gone.
  expect(clean(list(other, lunar))).toMatchObject({ devices: [{ id: "scale 2" }, { id: "scale 1" }] });
  expect(clean({ type: "connectResult", deviceId: lunar.id })).toBeUndefined();
});

test("only the profile of a workflow is recorded, and no other events", () => {
  const clean = createCleaners()["ws/v1/app/events"];
  const event = { version: 1, id: "1", event: "workflow.updated", timestamp: "t" };
  const profile = { title: "Default", steps: [] };
  const workflow = { id: "2", name: "Ana's", profile, context: { coffeeName: "Red Brick", baristaName: "Ana" } };
  expect(clean({ ...event, data: { revision: 3, workflow } })).toEqual({
    ...event,
    data: { revision: 3, workflow: { profile } },
  });
  expect(clean({ ...event, event: "webui.server.ready", data: { url: "http://192.168.1.20" } })).toBeUndefined();
});

test("a recording is cleaned", async () => {
  const text = writeRecording(await record((other) => other.advance(seconds(1))));
  expect(text).toContain('"id":"scale 1"');
  expect(text).not.toContain('"context"');
});

test("each message comes at its time, and a new listener gets the last one", async () => {
  mock.replay(recordingOf(water(50, 40), water(250, 30)));
  const first = await listen(mock, WATER);
  mock.advance(millis(49));
  expect(await first.received()).toEqual([]);
  mock.advance(millis(1));
  expect(await first.received()).toEqual([{ currentLevel: 40, refillLevel: 5 }]);
  const second = await listen(mock, WATER);
  expect(await second.received()).toEqual([{ currentLevel: 40, refillLevel: 5 }]);
  mock.advance(seconds(60));
  for (const { received } of [first, second]) expect(await received()).toEqual([{ currentLevel: 30, refillLevel: 5 }]);
});

test("services answer requests, and have the channels that aren't in the recording", async () => {
  simulate(mock);
  mock.replay(recordingOf(water(0, 12)));
  const [recorded, simulated] = [await listen(mock, WATER), await listen(mock, SNAPSHOT)];
  mock.advance(seconds(1));
  expect(await recorded.received()).toEqual([{ currentLevel: 12, refillLevel: 5 }]);
  expect((await simulated.received()).length).toBeGreaterThan(0);
  expect(await request(mock, "GET", "/api/v1/machine/capabilities")).toMatchObject({ status: 200 });
});

test("a recording that Decaid's spec doesn't allow is refused, and so is one that starts too late", async () => {
  const wrong = { at: 0, channel: WATER, message: { currentLevl: 5 } } as const;
  expect(() => mock.replay(recordingOf(wrong))).toThrow("has currentLevl, which isn't in the spec");
  simulate(mock);
  await listen(mock, WATER);
  expect(() => mock.replay(recordingOf(water(0, 1)))).toThrow("before anything is listening");
});

test("one from a real Decaid is only allowed because of the deviations that we know of", async () => {
  const recording = await loadRecording("simulated-shot");
  expect(() => mock.replay(recording)).not.toThrow();
  const bySpec = await MockDecaid.start({ deviations: [] });
  expect(() => bySpec.replay(recording)).toThrow("doesn't match the spec");
  await bySpec.close();
});
