// What a machine makes of messages and answers that come late, incomplete or not at all.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Message } from "../decaid/api.ts";
import { ScriptedTransport } from "../../test/scripted-transport.ts";
import type { DeviceId } from "./devices.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";
import { CONFIRM_WITHIN_MS } from "./live.ts";
import { createShots } from "./shots.ts";
import { createMachine, QUIET_AFTER_MS, type Starting } from "./machine.ts";

const INFO = "GET /api/v1/machine/info";
const CAPABILITIES = "GET /api/v1/machine/capabilities";
const COMMAND = "PUT /api/v1/machine/state/{newState}";
const READINGS = "ws/v1/machine/snapshot";
const WATER = "ws/v1/machine/waterLevels";
const EVENTS = "ws/v1/app/events";
const ok = { type: "ok", body: undefined } as const;

let decaid: ScriptedTransport;
let machine: ReturnType<typeof createMachine>;
beforeEach(() => {
  vi.useFakeTimers();
  decaid = new ScriptedTransport();
  machine = createMachine(
    decaid,
    "one" as DeviceId,
    createShots({ weight: () => undefined, recipe: () => undefined, isForDrinking: () => true }),
  );
});
afterEach(() => {
  machine.close();
  vi.useRealTimers();
});

type Status = NonNullable<Message<typeof READINGS>["state"]>;
const snapshot = (state: Status["state"], substate: Status["substate"] = "idle"): Message<typeof READINGS> => ({
  state: { state, substate } as Status,
  pressure: 1,
  targetPressure: 2,
  flow: 3,
  targetFlow: 4,
  groupTemperature: 5,
  targetGroupTemperature: 6,
  mixTemperature: 7,
  targetMixTemperature: 8,
  steamTemperature: 9,
  profileFrame: 10,
});
const say = (...status: Parameters<typeof snapshot>) => decaid.send(READINGS, snapshot(...status));

test("each reading ends up in its own place", async () => {
  await say("idle");
  expect(machine.readings).toEqual({
    state: { type: "ready" },
    pressure: 1,
    targetPressure: 2,
    flow: 3,
    targetFlow: 4,
    groupTemperature: 5,
    targetGroupTemperature: 6,
    mixTemperature: 7,
    targetMixTemperature: 8,
    steamTemperature: 9,
    profileStep: 10,
  });
});

test("when the machine goes quiet, there are no readings until it speaks again", async () => {
  await say("idle");
  await decaid.send(WATER, { currentLevel: 40, refillLevel: 5 });
  await vi.advanceTimersByTimeAsync(QUIET_AFTER_MS - 1);
  await say("idle");
  await vi.advanceTimersByTimeAsync(QUIET_AFTER_MS - 1);
  expect(machine.readings).toBeDefined();
  expect(machine.water).toEqual({ level: 40, refillLevel: 5 });
  await vi.advanceTimersByTimeAsync(1);
  expect(machine.readings).toBeUndefined();
  expect(machine.water).toBeUndefined();
  await say("sleeping");
  expect(machine.readings?.state).toEqual({ type: "sleeping" });
});

test("incomplete readings don't count", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { pressure: _, ...withoutPressure } = snapshot("idle");
  await decaid.send(READINGS, withoutPressure);
  await decaid.send(READINGS, { ...snapshot("idle"), flow: null as never });
  await decaid.send(READINGS, { ...snapshot("idle"), state: { state: "idle" } });
  await decaid.send(READINGS, { ...snapshot("idle"), state: undefined as never });
  expect(machine.readings).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(4);
  log.mockRestore();
  await say("idle");
  await decaid.send(WATER, { currentLevel: 40 });
  await decaid.send("ws/v1/machine/shotSettings", { targetSteamTemp: 150, targetSteamDuration: 50 });
  expect(machine.water).toBeUndefined();
  expect(machine.shotSettings).toBeUndefined();
});

test("only what's about the workflow says what the profile is", async () => {
  const event = (name: string, workflow: object) => ({
    version: 1,
    id: "1",
    timestamp: "",
    event: name,
    data: { workflow },
  });
  await decaid.send(EVENTS, { version: 1, id: "0", timestamp: "", event: "webui.server.ready" });
  await decaid.send(EVENTS, event("something.new", { profile: { title: "No", steps: [] } }));
  await decaid.send(EVENTS, event("workflow.updated", {}));
  await decaid.send(EVENTS, { version: 1, id: "0", timestamp: "", event: "workflow.updated" });
  await decaid.send(EVENTS, event("workflow.updated", { profile: { title: "No" } }));
  expect(machine.profile).toBeUndefined();
  await decaid.send(
    EVENTS,
    event("workflow.snapshot", { profile: { title: "One", isForDrinking: true, steps: [{ name: "a" }, {}] } }),
  );
  expect(machine.profile).toEqual({ title: "One", isForDrinking: true, steps: [{ name: "a" }, { name: "" }] });
  await decaid.send(EVENTS, event("workflow.updated", { profile: { title: "Two", steps: [{ name: "b" }] } }));
  expect(machine.profile).toEqual({ title: "Two", isForDrinking: true, steps: [{ name: "b" }] });
});

test("it has to be started at the group head, unless it says that it has no controller there", async () => {
  expect(machine.starting).toEqual({ type: "atGroupHead" });
  for (const answer of [{ type: "unreachable" }, ok, { type: "ok", body: {} }] as const) {
    await decaid.answer(INFO, answer);
    expect(machine.starting).toEqual({ type: "atGroupHead" });
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  }
  await decaid.answer(INFO, { type: "ok", body: { GHC: false } });
  expect(machine.starting.type).toBe("fromScreen");
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(decaid.asking(INFO)).toBe(0);
});

test("a machine is asked for its capabilities until it answers", async () => {
  for (const bad of [{ type: "unreachable" }, ok, { type: "ok", body: {} as never }] as const) {
    await decaid.answer(CAPABILITIES, bad);
    expect(machine.capabilities).toBeUndefined();
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  }
  await decaid.answer(CAPABILITIES, { type: "ok", body: { capabilities: ["preheat"] } });
  expect(machine.capabilities).toEqual(new Set(["preheat"]));
  await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
  expect(decaid.asking(CAPABILITIES)).toBe(0);
});

test("a command is done once a reading from after the answer says so", async () => {
  // It already seems to have stopped, but that's from before it was told, and it may have just started.
  await say("idle");
  const settled = vi.fn<() => void>();
  const result = machine.stop().finally(settled);
  expect(decaid.paramsOf(COMMAND)).toEqual({ newState: "idle" });
  await say("idle");
  await decaid.answer(COMMAND, ok);
  expect(settled).not.toHaveBeenCalled();
  await say("espresso", "pouring");
  expect(settled).not.toHaveBeenCalled();
  await say("espresso", "pouringDone");
  expect(await result).toEqual({ type: "done" });
  expect(vi.getTimerCount()).toBe(1);
});

test("a command that the machine doesn't follow is unconfirmed", async () => {
  await say("idle");
  const settled = vi.fn<() => void>();
  const result = machine.sleep().finally(settled);
  await decaid.answer(COMMAND, ok);
  await say("idle");
  await vi.advanceTimersByTimeAsync(CONFIRM_WITHIN_MS - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toEqual({ type: "unconfirmed" });
});

test("a command that Decaid doesn't take says why", async () => {
  const refused = machine.wake();
  await decaid.answer(COMMAND, { type: "refused", status: 500, reason: "no" });
  expect(await refused).toEqual({ type: "refused", reason: "no" });
  const unreachable = machine.wake();
  await decaid.answer(COMMAND, { type: "unreachable" });
  expect(await unreachable).toEqual({ type: "unreachable" });
});

test("when the machine goes away, its commands end and it's no longer asked anything", async () => {
  const result = machine.stop();
  await decaid.answer(COMMAND, ok);
  await decaid.answer(CAPABILITIES, { type: "unreachable" });
  await say("espresso", "pouring");
  machine.close();
  expect(await result).toEqual({ type: "unconfirmed" });
  expect(decaid.channels).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  await decaid.answer(INFO, { type: "ok", body: { GHC: false } });
  expect(machine.starting).toEqual({ type: "atGroupHead" });
});

test("a command isn't done when the machine does something else", async () => {
  await decaid.answer(INFO, { type: "ok", body: { GHC: false } });
  const { starting } = machine;
  if (starting.type !== "fromScreen") throw new Error("It has no group head controller.");
  const settled = vi.fn<(command: string) => void>();
  void starting.start("steam").then(() => settled("steam"));
  void machine.wake().then(() => settled("wake"));
  void machine.sleep().then(() => settled("sleep"));
  for (let command = 0; command < 3; command++) await decaid.answer(COMMAND, ok);

  await say("sleeping");
  expect(settled.mock.calls).toEqual([["sleep"]]);
  await say("espresso", "pouring");
  expect(settled.mock.calls).toEqual([["sleep"], ["wake"]]);
  await say("steam", "pouring");
  expect(settled.mock.calls).toEqual([["sleep"], ["wake"], ["steam"]]);
});

test("a machine that's started at its group head has nothing to start it with", () => {
  const press = (starting: Starting) => {
    // @ts-expect-error It may have to be started at the group head.
    void starting.start("espresso");
    if (starting.type === "fromScreen") void starting.start("espresso");
  };
  expect(press).toBeTypeOf("function");
});

test("an answer that comes late doesn't bring back an older recipe", async () => {
  const CHANGE = "PUT /api/v1/workflow";
  const workflow = (grinderSetting: string) => ({
    context: { targetDoseWeight: 18, targetYield: 36, grinderSetting },
  });
  const announce = (grind: string) =>
    decaid.send(EVENTS, {
      version: 1,
      id: grind,
      timestamp: "",
      event: "workflow.updated",
      data: { workflow: workflow(grind) },
    });
  const first = machine.changeRecipe({ grind: "2.4" });
  const second = machine.changeRecipe({ grind: "2.3" });
  await announce("2.4");
  await announce("2.3");
  // Another request, so it can take another time.
  await decaid.answer(CHANGE, { type: "ok", body: workflow("2.4") });
  expect(await first).toEqual({ type: "done" });
  expect(machine.recipe?.grind).toBe("2.3");
  await decaid.answer(CHANGE, { type: "ok", body: workflow("2.3") });
  expect(await second).toEqual({ type: "done" });
  expect(machine.recipe?.grind).toBe("2.3");

  // An answer that's faster than its announcement counts, or the old one would still be on screen.
  void machine.changeRecipe({ grind: "2.2" });
  await decaid.answer(CHANGE, { type: "ok", body: workflow("2.2") });
  expect(machine.recipe?.grind).toBe("2.2");
});
