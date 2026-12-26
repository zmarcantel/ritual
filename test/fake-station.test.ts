// The fake has to follow the real Station's rules. Its types already make sure that it has everything the real one has.

import { expect, test } from "vitest";
import { createFakeStation } from "./fake-station.ts";

test("it starts with a machine that's ready, and a scale", () => {
  const station = createFakeStation();
  expect(station.connection).toEqual({ type: "ready" });
  expect(station.machine?.readings?.state).toEqual({ type: "ready" });
  expect(station.machine?.starting).toEqual({ type: "atGroupHead" });
  expect(station.scale?.readings?.weight).toBe(0);
});

test("without a connection there's nothing, and afterwards it's all back", () => {
  const station = createFakeStation({
    grinder: { records: [{ id: "one" as never, brand: undefined, model: "Zero", changedElsewhere: undefined }] },
  });
  station.change({ connection: { type: "lost" } });
  expect(station).toMatchObject({ machine: undefined, scale: undefined, devices: [], sensors: [] });
  expect(station.grinder.records).toEqual([]);
  station.change({ connection: { type: "ready" } });
  expect(station.machine).toBeDefined();
  expect(station.grinder.records).toHaveLength(1);
});

test("a machine that's gone quiet has no water level either", () => {
  const station = createFakeStation({ machine: { readings: undefined } });
  expect(station.machine?.water).toBeUndefined();
  station.change({ machine: { readings: {} } });
  expect(station.machine?.water?.level).toBe(30);
});

test("a change leaves the rest alone, and other fake Stations too", () => {
  const station = createFakeStation();
  station.change({ machine: { readings: { pressure: 9 } } });
  station.change({ machine: { readings: { state: { type: "espresso", phase: "pouring" } } } });
  station.change({ machine: { capabilities: new Set(["preheat"]) } });
  expect(station.machine?.readings).toMatchObject({
    pressure: 9,
    flow: 0,
    state: { type: "espresso", phase: "pouring" },
  });
  expect(station.machine?.capabilities?.has("preheat")).toBe(true);
  // A state that has fewer fields doesn't keep those of the last one.
  station.change({ machine: { readings: { state: { type: "ready" } } } });
  expect(station.machine?.readings?.state).toEqual({ type: "ready" });
  expect(createFakeStation().machine?.readings?.pressure).toBe(0);
});

test("the wrong mode has a way out", async () => {
  const station = createFakeStation({ connection: { type: "wrongMode", mode: "full" } });
  const { connection } = station;
  if (connection.type !== "wrongMode") throw new Error("It should be in the wrong mode.");
  expect(await connection.switchToTracking()).toEqual({ type: "done" });
  expect(station.commands.switchToTracking).toHaveBeenCalledOnce();
});

test("half of a variant doesn't compile, nor does a command or something that isn't there", () => {
  const station = createFakeStation();
  const mistakes = () => {
    // @ts-expect-error: which mode?
    station.change({ connection: { type: "wrongMode" } });
    // @ts-expect-error: how far along?
    station.change({ machine: { readings: { state: { type: "espresso" } } } });
    // @ts-expect-error: use `commands`.
    station.change({ machine: { stop: async () => ({ type: "done" }) } });
    // @ts-expect-error: a typing mistake.
    station.change({ scale: { readings: { wieght: 5 } } });
  };
  expect(mistakes).toBeTypeOf("function");
});
