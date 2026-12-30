import { MockCoffees } from "./devices/coffees.ts";
import { MockDevices } from "./devices/devices.ts";
import { MockGrinder } from "./devices/grinder.ts";
import { MockHistory } from "./devices/history.ts";
import { MockHotWater } from "./devices/hot-water.ts";
import { MockInfo } from "./devices/info.ts";
import { MockMachine, type MachineOptions } from "./devices/machine.ts";
import { MockDisplay } from "./devices/display.ts";
import { MockPresence } from "./devices/presence.ts";
import { MockScale } from "./devices/scale.ts";
import type { MockDecaid } from "./server/server.ts";
import { MockSensors } from "./devices/sensors.ts";
import { MockPlugins } from "./devices/plugins.ts";
import { MockProfiles } from "./devices/profiles.ts";
import { MockSettings } from "./devices/settings.ts";
import { MockShots } from "./devices/shots.ts";
import { MockStore } from "./devices/store.ts";
import { MockWorkflow } from "./devices/workflow.ts";

export type Simulation = ReturnType<typeof simulate>;

/** Adds everything that Ritual talks to: a machine, a scale under its cup, and Decaid following along. There are no sensors or grinders until they're added. */
export function simulate(mock: MockDecaid, options?: MachineOptions) {
  // In this order, because each tick, the scale weighs what the machine just poured, and Decaid looks at both.
  const machine = mock.add(new MockMachine(mock.clock, options));
  const scale = mock.add(new MockScale(mock.clock, machine.service));
  const workflow = mock.add(new MockWorkflow(mock.clock, machine.service));
  const shots = mock.add(new MockShots(mock.clock, machine.service, scale.service, workflow.service));
  scale.service.isTareBlocked = () => {
    const { shot, blockTareDuringShot, gatewayMode } = shots.service.state;
    return blockTareDuringShot && shot !== undefined && shot.state !== "finished" && gatewayMode !== "full";
  };
  mock.add(new MockHotWater(mock.clock, machine.service, scale.service, workflow.service, shots.service));
  const presence = mock.add(new MockPresence(mock.clock, machine.service));
  const display = mock.add(new MockDisplay(machine.service));
  const store = mock.add(new MockStore());
  const settings = mock.add(new MockSettings(shots.service, scale.service));
  const profiles = mock.add(new MockProfiles());
  const coffees = mock.add(new MockCoffees(mock.clock));
  const history = mock.add(new MockHistory(mock.clock, workflow.service, coffees.service));
  const plugins = mock.add(new MockPlugins(coffees.service, history.service));
  shots.service.onFinished = (id, weight) => {
    history.service.save(id, weight);
    plugins.service.onShotStored(id);
  };
  const info = mock.add(new MockInfo());
  const sensors = mock.add(new MockSensors(mock.clock));
  const grinder = mock.add(new MockGrinder(mock.clock));
  const devices = mock.add(
    new MockDevices(mock.clock, machine.service, scale.service, sensors.service, grinder.service),
  );
  return {
    machine,
    scale,
    workflow,
    shots,
    settings,
    profiles,
    store,
    presence,
    display,
    coffees,
    history,
    plugins,
    info,
    sensors,
    grinder,
    devices,
  };
}
