// Runs the mock by itself, in real time, to look at Ritual without a machine: `npm run mock`.

import { parseArgs } from "node:util";
import { MockDecaid } from "./server/server.ts";
import { simulate } from "./simulate.ts";

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "8090" },
    bengle: { type: "boolean", default: false },
    /** With one, tap it by pressing Enter here. */
    "group-head-controller": { type: "boolean" },
  },
});

const mock = await MockDecaid.start({ port: Number(values.port) });
const groupHeadController = values["group-head-controller"];
const { machine } = simulate(mock, {
  model: values.bengle ? "Bengle" : "DE1",
  ...(groupHeadController === undefined ? {} : { groupHeadController }),
});
mock.run();
console.log(`A simulated ${machine.service.model} is at http://${mock.host}`);

if (machine.service.groupHeadController) {
  console.log("Press Enter to tap espresso on its group head, and again to stop.");
  process.stdin.on("data", () => machine.service.tapGroupHead("espresso"));
}

// What would fail a test is only worth a message here, unless it stopped the simulation.
setInterval(() => {
  for (const failure of mock.failures.splice(0)) console.error(failure);
}, 1_000);
