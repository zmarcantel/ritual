import { MockMachine, type MachineOptions } from "./machine.ts";
import { MockScale } from "./scale.ts";
import type { MockDecaid } from "./server.ts";
import { MockShots } from "./shots.ts";
import { MockWorkflow } from "./workflow.ts";

/** Adds everything that a shot needs: a machine, a scale under its cup, and Decaid following along. */
export function simulate(mock: MockDecaid, options?: MachineOptions) {
  // In this order, because each tick, the scale weighs what the machine just poured, and Decaid looks at both.
  const machine = mock.add(new MockMachine(mock.clock, options));
  const scale = mock.add(new MockScale(mock.clock, machine.service));
  const workflow = mock.add(new MockWorkflow(machine.service));
  const shots = mock.add(new MockShots(mock.clock, machine.service, scale.service, workflow.service));
  return { machine, scale, workflow, shots };
}
