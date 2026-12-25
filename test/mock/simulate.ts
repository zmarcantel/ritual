import { MockDevices } from "./devices/devices.ts";
import { MockMachine, type MachineOptions } from "./devices/machine.ts";
import { MockScale } from "./devices/scale.ts";
import type { MockDecaid } from "./server/server.ts";
import { MockSettings } from "./devices/settings.ts";
import { MockShots } from "./devices/shots.ts";
import { MockWorkflow } from "./devices/workflow.ts";

/** Adds everything that a shot needs: a machine, a scale under its cup, and Decaid following along. */
export function simulate(mock: MockDecaid, options?: MachineOptions) {
  // In this order, because each tick, the scale weighs what the machine just poured, and Decaid looks at both.
  const machine = mock.add(new MockMachine(mock.clock, options));
  const scale = mock.add(new MockScale(mock.clock, machine.service));
  const workflow = mock.add(new MockWorkflow(mock.clock, machine.service));
  const shots = mock.add(new MockShots(mock.clock, machine.service, scale.service, workflow.service));
  const settings = mock.add(new MockSettings(shots.service));
  const devices = mock.add(new MockDevices(mock.clock, machine.service, scale.service));
  return { machine, scale, workflow, shots, settings, devices };
}
