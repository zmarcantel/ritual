// @vitest-environment node

import { expect, test } from "vitest";
import { checklist, dueChecks, realDevice, simulated, type DecaidVersion } from "./recheck.ts";

const PINNED = { tag: "v0.9.6", commit: "abc" };
const check = (last: { decaid: DecaidVersion; how: "device" | "source" } | "never") => ({
  recheck: realDevice({ steps: "Wake it.", source: "lib/a.dart", last }),
});
const deviations = {
  automatic: { recheck: simulated },
  seen: check({ decaid: "v0.9.6", how: "device" }),
  read: check({ decaid: "v0.9.6", how: "source" }),
  old: check({ decaid: "v0.9.5", how: "device" }),
  beta: check({ decaid: "v0.9.6-beta.2", how: "source" }),
  neverDone: check("never"),
};

test("a check counts only for the release it was done with", () => {
  expect(dueChecks(deviations, PINNED.tag).map(({ name }) => name)).toEqual(["old", "beta", "neverDone"]);
});

test("the checklist says what to do, and what was done before", () => {
  const { old, beta, neverDone } = deviations;
  expect(checklist(dueChecks({ old, beta, neverDone }, PINNED.tag), PINNED)).toBe(`To check by hand for Decaid v0.9.6:

- [ ] \`old\`
  - On a device: Wake it.
  - Or in its source: https://github.com/decentespresso/decaid/blob/abc/lib/a.dart
  - Last checked: v0.9.5, on a device

- [ ] \`beta\`
  - On a device: Wake it.
  - Or in its source: https://github.com/decentespresso/decaid/blob/abc/lib/a.dart
  - Last checked: v0.9.6-beta.2, in its source

- [ ] \`neverDone\`
  - On a device: Wake it.
  - Or in its source: https://github.com/decentespresso/decaid/blob/abc/lib/a.dart
  - Last checked: never

If it's still so, update \`last\` in test/mock/faults/deviations.ts. If not, delete the deviation.`);
  expect(checklist([], PINNED)).toBe("Nothing has to be checked by hand for Decaid v0.9.6.");
});

test("a version has to look like one of Decaid's", () => {
  // @ts-expect-error -- without its `v`, it would never match the pinned release
  const wrong = check({ decaid: "0.9.6", how: "device" });
  expect(dueChecks({ wrong }, PINNED.tag)).toHaveLength(1);
});
