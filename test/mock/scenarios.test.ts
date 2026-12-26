// @vitest-environment node

import { afterEach, beforeEach, expect, test } from "vitest";
import type { MachineSnapshot, ScaleSnapshot, ScaleStatus, ShotStateEvent } from "../../.decaid/websocket-schemas.ts";
import { play, type ScenarioName } from "./scenarios.ts";
import { listen } from "./server/client.ts";
import { MockDecaid } from "./server/server.ts";
import { seconds } from "./server/units.ts";

let mock: MockDecaid;
beforeEach(async () => {
  mock = await MockDecaid.start({ deviations: [] });
});
afterEach(() => mock.close());

/** Starts it, and gives a way to make shots, which says what a skin hears during each. */
async function start(name: ScenarioName) {
  const decaid = play(mock, name);
  const channels = {
    machine: await listen(mock, "ws/v1/machine/snapshot"),
    scale: await listen(mock, "ws/v1/scale/snapshot"),
    shot: await listen(mock, "ws/v1/machine/shotState"),
  };
  const heard = async () => ({
    machine: (await channels.machine.received()) as MachineSnapshot[],
    scale: (await channels.scale.received()) as (ScaleSnapshot | ScaleStatus)[],
    shot: (await channels.shot.received()) as ShotStateEvent[],
  });
  async function shot(duration = seconds(60)) {
    decaid.scale.service.tare();
    await heard();
    decaid.machine.service.tapGroupHead("espresso");
    mock.advance(duration);
    return heard();
  }
  return { decaid, shot, heard };
}
type Heard = Awaited<ReturnType<Awaited<ReturnType<typeof start>>["heard"]>>;

/** The flow at some point of the pour, from 0 to 1. A pour starts with a short burst, whatever happens later. */
function flowAt({ machine }: Heard, point: number): number | undefined {
  const pouring = machine.filter(({ state }) => state?.substate === "pouring");
  return pouring[Math.floor(pouring.length * point)]?.flow;
}
const reasons = ({ shot }: Heard) => shot.flatMap(({ decision }) => (decision ? [decision.reason] : []));
const statuses = ({ scale }: Heard) => scale.flatMap((message) => ("status" in message ? [message.status] : []));

/** The second shot is there because each has to go the same way. */
const SHOTS = ["first", "second"];

test("a normal shot stops at its weight", async () => {
  const { decaid, shot } = await start("normalShot");
  for (const _ of SHOTS) {
    const heard = await shot();
    expect(reasons(heard)).toContain("targetWeight");
    expect(flowAt(heard, 0.3)).toBeCloseTo(2, 0);
    expect(flowAt(heard, 0.9)).toBeCloseTo(2, 0);
    expect(statuses(heard)).toEqual([]);
    expect(decaid.scale.service.weight).toBeCloseTo(36, -1);
  }
});

test("channeling makes it flow faster halfway, and Decaid still stops it", async () => {
  const { shot } = await start("channeling");
  for (const _ of SHOTS) {
    const heard = await shot();
    expect(reasons(heard)).toContain("targetWeight");
    expect(flowAt(heard, 0.3)).toBeCloseTo(2, 0);
    expect(flowAt(heard, 0.9)).toBeGreaterThan(4);
  }
});

test("when the scale drops out, the shot runs past its weight, and the scale comes back", async () => {
  const { decaid, shot } = await start("scaleDropsOut");
  for (const _ of SHOTS) {
    const heard = await shot(seconds(90));
    expect(reasons(heard)).not.toContain("targetWeight");
    expect(statuses(heard)).toEqual(["disconnected", "connected"]);
    expect(decaid.scale.service.weight).toBeGreaterThan(60);
    expect(decaid.machine.service.status.state).toBe("idle");
  }
});

test("a tank that runs empty is enough for one shot, and is filled after that", async () => {
  const { decaid, shot, heard } = await start("tankRunsEmpty");
  for (const _ of SHOTS) {
    const during = await shot(seconds(30));
    expect(reasons(during)).toContain("targetWeight");
    expect(during.machine.at(-1)?.state?.state).toBe("needsWater");
    // It can't make anything like this.
    decaid.machine.service.tapGroupHead("espresso");
    expect(decaid.machine.service.status.state).toBe("needsWater");
    mock.advance(seconds(15));
    expect((await heard()).machine.at(-1)?.state?.state).toBe("idle");
  }
});

test("when the machine disconnects, it goes silent until after the shot, which nothing stops", async () => {
  const { decaid, shot, heard } = await start("machineDisconnects");
  for (const _ of SHOTS) {
    const during = await shot(seconds(40));
    expect(reasons(during)).toEqual(expect.arrayContaining(["disconnected"]));
    expect(reasons(during)).not.toContain("targetWeight");
    expect(during.machine.at(-1)?.state?.state).toBe("espresso");
    while (decaid.machine.service.status.state === "espresso") mock.advance(seconds(1));
    mock.advance(seconds(3));
    expect((await heard()).machine).toEqual([]);
    mock.advance(seconds(3));
    expect((await heard()).machine.at(-1)?.state?.state).toBe("idle");
  }
});
