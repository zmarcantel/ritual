// @vitest-environment node

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { rememberBefore } from "./before.ts";

test("after a run that was interrupted, somebody says whether to put back what was there before it", async () => {
  const folder = await mkdtemp(join(tmpdir(), "ritual-before-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  const file = join(folder, "build/before.json");
  const remember = (now: string, putsBack?: string) => rememberBefore(file, async () => now, putsBack);
  expect((await remember("before")).state).toBe("before");
  // That run was killed, so it never forgot.
  await expect(remember("what the tests left")).rejects.toThrow("PUT_BACK=yes");
  expect((await remember("what the tests left", "yes")).state).toBe("before");
  const { state, forget } = await remember("changed since", "no");
  expect(state).toBe("changed since");
  await forget();
  expect((await remember("later")).state).toBe("later");
});
