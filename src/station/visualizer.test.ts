// Whether a shot arrives at Visualizer, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { reachOnPage, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import type { ShotId } from "./history.ts";
import { createStation, type Station } from "./station.ts";
import { LOOK_EVERY_MS, LOOK_LATER_EVERY_MS, type UploadState } from "./visualizer.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
let station: Station;
const SHOT = "shot-1" as ShotId;
const ACCOUNT = { Username: "somebody", Password: { isSet: true } };
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  decaid.plugins.service.state.visualizer.settings = ACCOUNT;
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const state = () => station.visualizer.latest?.state;
/** Lets Ritual look again and again, until it's that. */
async function lookUntil(what: UploadState): Promise<void> {
  while (state() !== what) {
    await vi.advanceTimersByTimeAsync(LOOK_EVERY_MS);
    // One turn, so that the answer arrives.
    let turns = 0;
    await reachOnPage(mock, () => turns++ > 0);
  }
}

test("a shot is uploading until it has arrived", async () => {
  decaid.plugins.service.state.visualizer.lastUpload = "an older shot";
  await station.visualizer.follow(SHOT, 28);
  await reachOnPage(mock, () => state() === "uploading");
  decaid.plugins.service.state.visualizer.lastUpload = SHOT;
  await vi.advanceTimersByTimeAsync(LOOK_EVERY_MS);
  await reachOnPage(mock, () => state() === "uploaded");
  expect(station.visualizer.latest).toEqual({ id: SHOT, state: "uploaded" });
});

test("one that doesn't arrive has failed, unless it comes late", async () => {
  await station.visualizer.follow(SHOT, 28);
  await reachOnPage(mock, () => state() === "uploading");
  await lookUntil("failed");
  decaid.plugins.service.state.visualizer.lastUpload = SHOT;
  await vi.advanceTimersByTimeAsync(LOOK_LATER_EVERY_MS);
  await reachOnPage(mock, () => state() === "uploaded");
  expect(station.visualizer.latest).toEqual({ id: SHOT, state: "uploaded" });
});

test.for([
  ["there's no account", { settings: {} }],
  ["the password is missing", { settings: { Username: "somebody", Password: { isSet: false } } }],
  ["uploading is off", { settings: { ...ACCOUNT, AutoUpload: false } }],
  ["the plugin is off", { isLoaded: false }],
  ["the shot is shorter than what somebody set", { settings: { ...ACCOUNT, LengthThreshold: 30 } }],
] as const)("nothing is said when %s", async ([, change]) => {
  Object.assign(decaid.plugins.service.state.visualizer, change);
  await station.visualizer.follow(SHOT, 28);
  await vi.advanceTimersByTimeAsync(LOOK_EVERY_MS);
  expect(station.visualizer.latest).toBeUndefined();
});
