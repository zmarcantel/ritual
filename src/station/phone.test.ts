// What a phone leaves for the tablet, against the mock.

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { simulate, type Simulation } from "../../test/mock/simulate.ts";
import { stopRitualsClock } from "../../test/simulation.ts";
import { createTransport, type Transport } from "../decaid/transport.ts";
import { ASK_AGAIN_MS } from "./keep-asking.ts";
import { createPhone, newVisit, tellTablet, visitIn, type FromPhone, type VisitId } from "./phone.ts";

let mock: MockDecaid;
let decaid: Simulation;
let transport: Transport;
beforeEach(async () => {
  stopRitualsClock();
  mock = await MockDecaid.start();
  decaid = simulate(mock);
  transport = createTransport({ http: `http://${mock.host}`, ws: `ws://${mock.host}` });
});
afterEach(async () => {
  transport.close();
  await mock.close();
  vi.useRealTimers();
});
const kept = () => (decaid.store.service.state.kept["ritual-phone"] ??= {});
/** Lets the tablet look again until something is true. */
async function until(isTrue: () => boolean): Promise<void> {
  while (!isTrue()) await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS / 10);
}
function listen(visit: VisitId) {
  const heard: FromPhone[] = [];
  return { heard, stop: createPhone(transport).listen(visit, (what) => heard.push(what)) };
}

test("the tablet hears that the page is open, and then the answer, and leaves nothing behind", async () => {
  const visit = newVisit();
  const { heard, stop } = listen(visit);
  await until(() => visit in kept());
  expect(await tellTablet(transport, visit, { type: "opened" })).toBe("told");
  await until(() => heard.length === 1);
  expect(await tellTablet(transport, visit, { type: "answered", text: "{}" })).toBe("told");
  await until(() => heard.length === 2);
  expect(heard).toMatchObject([{ type: "opened" }, { type: "answered", text: "{}" }]);
  stop();
  await until(() => !(visit in kept()));
  // Somebody pastes once more, but nobody is waiting.
  expect(await tellTablet(transport, visit, { type: "answered", text: "{}" })).toBe("gone");
  expect(kept()).toEqual({});
});

test("an answer isn't lost when the phone opens the page again", async () => {
  const visit = newVisit();
  const { heard, stop } = listen(visit);
  await until(() => visit in kept());
  await tellTablet(transport, visit, { type: "answered", text: "{}" });
  expect(await tellTablet(transport, visit, { type: "opened" })).toBe("told");
  await until(() => heard.length > 0);
  expect(heard).toMatchObject([{ type: "answered" }]);
  stop();
});

test("what an earlier tablet left is thrown away, but not what another one waits for", async () => {
  const [old, others, visit] = [newVisit(), newVisit(), newVisit()];
  const now = vi.getMockedSystemTime()!.getTime();
  kept()[old] = { type: "waiting", at: now - 2 * 86_400_000 };
  kept()[others] = { type: "waiting", at: now - 60_000 };
  const { stop } = listen(visit);
  await until(() => !(old in kept()) && visit in kept());
  expect(Object.keys(kept()).sort()).toEqual([others, visit].sort());
  stop();
});

test("what isn't from Ritual's page is ignored", async () => {
  const visit = newVisit();
  const { heard, stop } = listen(visit);
  await until(() => visit in kept());
  kept()[visit] = { type: "answered", at: "today", text: 7 };
  kept()["something else"] = "nonsense";
  await vi.advanceTimersByTimeAsync(3 * ASK_AGAIN_MS);
  expect(heard).toEqual([]);
  expect(visitIn("something else")).toBeUndefined();
  stop();
});

test("an answer is told once, however long the tablet goes on listening", async () => {
  const visit = newVisit();
  const { heard, stop } = listen(visit);
  await until(() => visit in kept());
  await tellTablet(transport, visit, { type: "answered", text: "{}" });
  await until(() => heard.length > 0);
  // Each look begins once the one before is over.
  const asked = vi.spyOn(globalThis, "fetch");
  await until(() => asked.mock.calls.length >= 4);
  asked.mockRestore();
  expect(heard).toHaveLength(1);
  stop();
});
