// The Station, with what a real Decaid sent.

import { until } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadRecording } from "../../test/mock/recording.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock } from "../../test/simulation.ts";
import { createTransport } from "../decaid/transport.ts";
import { createStation } from "./station.ts";

beforeEach(stopRitualsClock);
afterEach(() => {
  vi.useRealTimers();
});

test("follows a recorded shot from start to end", async () => {
  const mock = await MockDecaid.start();
  // For what Ritual asks for.
  simulate(mock).settings.service.state.gatewayMode = "tracking";
  mock.replay(await loadRecording("simulated-shot"));
  const transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  const station = createStation(transport);
  await until(() => station.connection.type === "ready");
  // Otherwise the recording begins while Ritual is still asking, and it misses the first moments.
  await until(() => station.store.all !== undefined);

  const isAt = (type: string, phase?: string) => () => {
    const state = station.machine?.readings?.state;
    return state?.type === type && (phase === undefined || ("phase" in state && state.phase === phase));
  };
  await reach(mock, isAt("espresso", "pouring"));
  // It has been sent, but each channel is a connection of its own, so it can come later than the readings.
  await until(() => station.machine?.profile?.title === "Default");
  await reach(mock, () => (station.scale?.readings?.weight ?? 0) > 5);
  expect(station.machine?.readings?.flow).toBeGreaterThan(0);
  await reach(mock, isAt("ready"));
  await reach(mock, () => (station.scale?.readings?.weight ?? 0) > 25);
  expect(station.machine?.water?.level).toBeGreaterThan(0);

  await reach(mock, () => station.shots.latest?.phase === "over");
  const shot = station.shots.latest!;
  // As in the recording, from the first "pouring" to the last. Decaid's simulated machine is quicker than a real one.
  expect(shot.seconds).toBeCloseTo(4.4, 1);
  expect(shot.samples.length).toBeGreaterThan(20);
  expect(shot.samples.map(({ seconds }) => seconds)).toEqual(
    shot.samples.map(({ seconds }) => seconds).toSorted((a, b) => a - b),
  );
  expect(shot.weight).toBeGreaterThan(25);

  station.close();
  transport.close();
  await mock.close();
});
