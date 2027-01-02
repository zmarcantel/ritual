// Shots that nothing would stop at their weight, with the mock's Decaid, over a real network connection.

import { until } from "solid-js";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { play, type ScenarioName } from "../../test/mock/scenarios.ts";
import { TICK } from "../../test/mock/server/clock.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import type { Simulation } from "../../test/mock/simulate.ts";
import { reach, stopRitualsClock, whileMoving } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { createStation, type Station } from "./station.ts";

let mock: MockDecaid;
let transport: Transport;
let station: Station;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
});
afterEach(async () => {
  station.close();
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
async function start(scenario: ScenarioName, { needsScale = true } = {}): Promise<Simulation> {
  const decaid = play(mock, scenario);
  Object.assign(decaid.settings.service.state, { gatewayMode: "tracking", blockOnNoScale: needsScale });
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  await until(() => station.safety.isOn === needsScale);
  await reach(mock, () => station.scale?.readings && station.machine?.readings && station.machine.recipe);
  return decaid;
}
const state = () => station.machine?.readings?.state.type;
async function shoot(decaid: Simulation) {
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => state() === "espresso");
  await reach(mock, () => state() === "ready");
  await reach(mock, () => station.shots.latest?.phase === "over");
}

test.for(["scaleDropsOut", "scaleGoesQuiet"] as const)("%s: it's stopped, and says why", async (scenario) => {
  const decaid = await start(scenario);
  await shoot(decaid);
  expect(station.guard.stopped).toBe("scaleLost");
  expect(station.guard.isScaleFlaky).toBe(true);
  // It was at 15 g, with 2 seconds to go. Without Ritual, it would have run to over 100 g.
  expect(decaid.scale.service.state.load).toBeLessThan(26);
});

test.for(["scaleBlinks", "scaleComesBack"] as const)("%s: it goes on, and stops at its weight", async (scenario) => {
  const decaid = await start(scenario);
  await shoot(decaid);
  expect(station.guard.stopped).toBeUndefined();
  expect(station.guard.isScaleFlaky).toBe(true);
  expect(decaid.scale.service.weight).toBeGreaterThan(33);
  expect(decaid.scale.service.weight).toBeLessThan(39);
});

test("a scale that's connected but hasn't said anything yet doesn't stop a shot from starting", async () => {
  const decaid = play(mock, "normalShot");
  Object.assign(decaid.settings.service.state, { gatewayMode: "tracking", blockOnNoScale: true });
  decaid.scale.service.state.isQuiet = true;
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
  station = createStation(transport);
  await reach(mock, () => station.scale && station.machine?.readings);
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => state() === "espresso");
  decaid.scale.service.state.isQuiet = false;
  await reach(mock, () => state() === "ready");
  expect(station.guard.stopped).toBeUndefined();
  expect(decaid.scale.service.weight).toBeGreaterThan(33);
});

test("switched off, nothing is stopped", async () => {
  const decaid = await start("scaleDropsOut", { needsScale: false });
  await shoot(decaid);
  expect(station.guard.stopped).toBeUndefined();
  expect(decaid.scale.service.state.load).toBeGreaterThan(60);
});

test("a shot that starts while the last one is settling is stopped at once", async () => {
  const decaid = await start("normalShot");
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.guard.isLastShotSettling && state() === "ready");
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.guard.stopped === "lastShotSettling");
  await reach(mock, () => state() === "ready");
  // No water got to the puck.
  expect(station.shots.previous).toBeUndefined();
});

test("so is one that starts just when Decaid has finished the last one", async () => {
  const decaid = await start("normalShot");
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.guard.isLastShotSettling);
  // Without giving the network a turn, because that moment is over in the next tick.
  while (decaid.shots.service.state.shot?.state !== "finished") mock.advance(TICK);
  const before = decaid.scale.service.state.load;
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.guard.stopped === "lastShotSettling");
  await reach(mock, () => state() === "ready");
  // With hardly any water.
  expect(decaid.scale.service.state.load - before).toBeLessThan(2);
});

test("the switch is Decaid's own", async () => {
  const decaid = await start("normalShot", { needsScale: false });
  expect(await whileMoving(mock, station.safety.turn(true))).toEqual({ type: "done" });
  expect(decaid.settings.service.state.blockOnNoScale).toBe(true);
  expect(station.safety.isOn).toBe(true);
});

test("a shot that's a mistake is stopped before there's water, isn't one of the shots, and is asked about once", async () => {
  const decaid = await start("normalShot");
  const isMistake = vi.fn<() => boolean>().mockReturnValueOnce(true).mockReturnValue(false);
  station.guard.stopsMistakes(isMistake);
  decaid.machine.service.tapGroupHead("flush");
  await reach(mock, () => state() === "flush");
  await reach(mock, () => state() === "ready");
  expect(isMistake).not.toHaveBeenCalled();
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => station.guard.stopped === "mistake");
  await reach(mock, () => state() === "ready");
  expect(isMistake).toHaveBeenCalledOnce();
  expect([station.shots.latest, decaid.scale.service.state.load]).toEqual([undefined, 0]);
  await shoot(decaid);
  expect(station.guard.stopped).toBeUndefined();
  expect(station.shots.latest?.number).toBe(1);
});

test("a mistake that only stops once water flows still isn't one of the shots", async () => {
  const decaid = await start("normalShot");
  station.guard.stopsMistakes(() => true);
  // A real machine is slower than the mock, and may let a few drops through.
  let hasFlowed = false;
  decaid.machine.service.refuses = (wanted) => wanted === "idle" && !hasFlowed;
  decaid.machine.service.tapGroupHead("espresso");
  await reach(mock, () => {
    const now = station.machine?.readings?.state;
    return now?.type === "espresso" && (now.phase === "preinfusion" || now.phase === "pouring");
  });
  hasFlowed = true;
  await reach(mock, () => state() === "ready");
  expect(station.guard.stopped).toBe("mistake");
  expect(station.shots.latest).toBeUndefined();
});
