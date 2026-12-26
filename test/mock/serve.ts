// Runs the mock by itself, in real time, to look at Ritual without a machine: `npm run mock`.

import { parseArgs } from "node:util";
import { MockDecaid } from "./server/server.ts";
import { isScenario, play, SCENARIOS } from "./scenarios.ts";

const { values } = parseArgs({
  // For `--no-group-head-controller`.
  allowNegative: true,
  options: {
    port: { type: "string", default: "8090" },
    bengle: { type: "boolean", default: false },
    /** What happens during a shot: a name from `scenarios.ts`. */
    scenario: { type: "string", default: "normalShot" },
    /** With one, tap it by pressing Enter here. */
    "group-head-controller": { type: "boolean", default: true },
  },
});

const { scenario } = values;
if (!isScenario(scenario)) {
  console.error(`There's no scenario "${scenario}". These are the ones there are:\n`);
  for (const [name, { about }] of Object.entries(SCENARIOS)) console.error(`  ${name}: ${about}`);
  process.exit(1);
}

const mock = await MockDecaid.start({ port: Number(values.port), stubs: true });
const { machine } = play(mock, scenario, {
  model: values.bengle ? "Bengle" : "DE1",
  groupHeadController: values["group-head-controller"],
});
mock.run();
console.log(`A simulated ${machine.service.model} is at http://${mock.host}. ${SCENARIOS[scenario].about}`);

if (machine.service.groupHeadController) {
  console.log("Press Enter to tap espresso on its group head, and again to stop.");
  process.stdin.on("data", () => machine.service.tapGroupHead("espresso"));
}

// What would fail a test is only worth a message here, unless it stopped the simulation.
setInterval(() => {
  for (const failure of mock.failures.splice(0)) console.error(failure);
}, 1_000);
