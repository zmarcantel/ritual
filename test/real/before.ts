// What was in Decaid before the tests. On a Mac it can be the one that you use yourself.

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export interface Before<T> {
  readonly state: T;
  /** Once it's all put back. */
  readonly forget: () => Promise<void>;
}

/**
 * Reads what's there, and keeps it in a file until it's put back. A run that was killed leaves the file. Only whoever uses that Decaid knows
 * whether it's still right to put that back, because they may have changed something since. So it stops and asks, and `putsBack` is the
 * answer: "yes", or "no" to go on from what's there now.
 */
export async function rememberBefore<T>(
  file: string,
  read: () => Promise<T>,
  putsBack: string | undefined,
): Promise<Before<T>> {
  const forget = () => rm(file, { force: true });
  const left = await readFile(file, "utf8").catch(() => undefined);
  if (left !== undefined && putsBack === "yes") return { state: JSON.parse(left) as T, forget };
  if (left !== undefined && putsBack !== "no") {
    throw new Error(
      `The last run was interrupted, and left its changes in Decaid. What was there before is in ${file}. Run this again with PUT_BACK=yes to put that back afterward, or with PUT_BACK=no if you've used Decaid since and want to keep it as it is now.`,
    );
  }
  const state = await read();
  await mkdir(dirname(file), { recursive: true });
  // One that's only half written would be worse than none.
  await writeFile(`${file}.new`, JSON.stringify(state));
  await rename(`${file}.new`, file);
  return { state, forget };
}
