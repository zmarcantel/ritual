import type { MockDecaid } from "./server/server.ts";
import type { Service } from "./server/service.ts";
import { millimeters, millis, seconds, type Millis } from "./server/units.ts";
import { simulate, type Simulation } from "./simulate.ts";
import type { MachineOptions } from "./devices/machine.ts";

// Situations by name, so that a test or `npm run mock` can say which one it wants.

interface Scenario {
  /** What happens, for whoever has to choose one. */
  readonly about: string;
  /** What's different from the start. */
  readonly begin?: (decaid: Simulation) => void;
  /** What happens after that, one after the other, and then from the first again. So every shot goes the same way. */
  readonly steps?: readonly Step[];
}

interface Step {
  /** `waited` is how long it has been since the step before. */
  readonly when: (decaid: Simulation, waited: Millis) => boolean;
  readonly run: (decaid: Simulation) => void;
}

/** How much coffee is in the cup when something goes wrong during a shot. The target is 36 g. */
const HALFWAY = 15;
/** Short enough for Ritual to let the shot go on. */
const BLINK = millis(1_500);
/** How long someone takes to fill the tank. */
const FILLING = seconds(15);

const isBrewing = ({ machine }: Simulation) => machine.service.status.state === "espresso";
const isHalfway = (decaid: Simulation) => isBrewing(decaid) && decaid.scale.service.weight >= HALFWAY;
const isOver = (decaid: Simulation) => !isBrewing(decaid);

const nearlyEmpty = ({ machine: { service } }: Simulation) => {
  service.state.waterLevel = millimeters(service.state.refillLevel + 0.5);
};

export const SCENARIOS = {
  normalShot: { about: "Nothing goes wrong. A shot stops at its target weight." },
  channeling: {
    about: "Halfway through a shot, the water finds a way through the coffee, and it flows much faster.",
    steps: [
      { when: isHalfway, run: ({ machine }) => (machine.service.state.puckResistance = 0.35) },
      { when: isOver, run: ({ machine }) => (machine.service.state.puckResistance = 1) },
    ],
  },
  scaleDropsOut: {
    about: "Halfway through a shot, the scale is gone, so nothing stops it at its weight. It's back after the shot.",
    steps: [
      { when: isHalfway, run: ({ scale }) => (scale.service.state.connected = false) },
      { when: isOver, run: ({ scale }) => (scale.service.state.connected = true) },
    ],
  },
  scaleGoesQuiet: {
    about:
      "Halfway through a shot, the scale stops talking, but stays connected, as with a weak battery. It talks again after the shot.",
    steps: [
      { when: isHalfway, run: ({ scale }) => (scale.service.state.isQuiet = true) },
      { when: isOver, run: ({ scale }) => (scale.service.state.isQuiet = false) },
    ],
  },
  scaleBlinks: {
    about: "Halfway through a shot, the scale says nothing for a second and a half.",
    steps: [
      { when: isHalfway, run: ({ scale }) => (scale.service.state.isQuiet = true) },
      { when: (_, waited) => waited >= BLINK, run: ({ scale }) => (scale.service.state.isQuiet = false) },
      { when: isOver, run: () => {} },
    ],
  },
  scaleComesBack: {
    about:
      "Halfway through a shot, the scale is disconnected for a second and a half. Decaid doesn't look at it again in this shot.",
    steps: [
      { when: isHalfway, run: ({ scale }) => (scale.service.state.connected = false) },
      { when: (_, waited) => waited >= BLINK, run: ({ scale }) => (scale.service.state.connected = true) },
      { when: isOver, run: () => {} },
    ],
  },
  tankRunsEmpty: {
    about: "There's enough water for one shot. Then the machine asks for more, and gets it 15 seconds later.",
    begin: nearlyEmpty,
    steps: [
      { when: ({ machine }) => machine.service.status.state === "needsWater", run: () => {} },
      { when: (_, waited) => waited >= FILLING, run: nearlyEmpty },
    ],
  },
  machineDisconnects: {
    about: "Halfway through a shot, Decaid loses the machine, which carries on. It's back 5 seconds after the shot.",
    steps: [
      { when: isHalfway, run: ({ machine }) => (machine.service.state.connected = false) },
      { when: isOver, run: () => {} },
      { when: (_, waited) => waited >= seconds(5), run: ({ machine }) => (machine.service.state.connected = true) },
    ],
  },
} satisfies Readonly<Record<string, Scenario>>;

export type ScenarioName = keyof typeof SCENARIOS;

export const isScenario = (name: string): name is ScenarioName => Object.hasOwn(SCENARIOS, name);

/** Like `simulate`, but it goes as the scenario says. */
export function play(mock: MockDecaid, name: ScenarioName, options?: MachineOptions): Simulation {
  const decaid = simulate(mock, options);
  const { begin, steps = [] }: Scenario = SCENARIOS[name];
  begin?.(decaid);
  let next = 0;
  let since = mock.clock.now;
  const director: Service<never, never> = {
    state: {},
    routes: {},
    channels: {},
    // Added last, so it sees what the others just did, and changes it before they send it.
    tick(now) {
      const step = steps[next];
      if (!step?.when(decaid, millis(now - since))) return;
      step.run(decaid);
      next = (next + 1) % steps.length;
      since = now;
    },
  };
  mock.add(director);
  return decaid;
}
