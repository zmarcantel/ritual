// Lists the deviations that someone has to check by hand, because only a real device shows them. Fails if there are any, so
// that a release can't forget them.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as known from "../test/mock/faults/deviations.ts";
import { checklist, dueChecks } from "../test/mock/faults/recheck.ts";
import type { DecaidLock } from "./decaid/sync.ts";

const lock: DecaidLock = JSON.parse(await readFile(join(import.meta.dirname, "..", "decaid.lock.json"), "utf8"));
const { DEVIATIONS: _, ...deviations } = known;
const due = dueChecks(deviations, lock.tag);
console.log(checklist(due, lock));
if (due.length > 0) process.exitCode = 1;
