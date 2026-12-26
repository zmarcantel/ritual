// Records what a Decaid sends, until you press Enter: `npm run record -- my-shot --about "A flat white on my DE1"`.

import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { startRecording, writeRecording } from "./recording.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    /** Where Decaid is, such as `192.168.1.20:8080`. */
    host: { type: "string", default: "localhost:8080" },
    about: { type: "string", default: "" },
  },
});
const [name] = positionals;
if (!name || !/^[\w-]+$/.test(name)) {
  console.error('Give it a name, of letters, digits and "-": npm run record -- my-shot --about "What happens"');
  process.exit(1);
}

// Not where they're committed: someone has to look at it first.
const directory = join(import.meta.dirname, "../../build/recordings");
const path = join(directory, `${name}.jsonl`);
if (existsSync(path)) {
  console.error(`There's already a recording called ${name}: ${path}`);
  process.exit(1);
}

const { host, about } = values;
const info = (await (await fetch(`http://${host}/api/v1/info`)).json()) as { version?: string };
const recording = await startRecording(host);
console.log(`Listening to Decaid ${info.version} at ${host}. Press Enter to stop.`);
await once(process.stdin, "data");
await recording.stop();

const { messages } = recording;
await mkdir(directory, { recursive: true });
await writeFile(path, writeRecording({ about, decaid: info.version ?? "unknown", messages }));
console.log(`${messages.length} messages, in ${path}`);
process.exit();
