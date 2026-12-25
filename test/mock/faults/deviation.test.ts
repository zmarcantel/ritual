// @vitest-environment node

import { expect, test } from "vitest";
import { simulated } from "./recheck.ts";
import { Deviations, gap, localTimes, reported, reshaped, unreported, unspecified } from "./deviation.ts";
import type { Service } from "../server/service.ts";

const report = unreported("…");
const LIST = "GET /api/v1/sensors";
const EXECUTE = "POST /api/v1/sensors/{id}/execute";
const READINGS = "ws/v1/sensors/{id}/snapshot";

test("what a deviation makes has to match its own schema", () => {
  const wrong = reshaped({
    report,
    recheck: simulated,
    replies: { [LIST]: { 200: { change: () => "x", schema: { type: "array" } } } },
  });
  expect(() => new Deviations([wrong], []).toReal(LIST, { status: 200, body: [] }, {})).toThrow(
    "doesn't match its own schema:  must be array",
  );
});

test("only the status it's for is reshaped", () => {
  const wrong = reshaped({
    report,
    recheck: simulated,
    replies: { [LIST]: { 200: { change: () => "x", schema: { type: "string" } } } },
  });
  const deviations = new Deviations([wrong], []);
  expect(deviations.toReal(LIST, { status: 200, body: [] }, {}).body).toBe("x");
  expect(deviations.toReal(LIST, { status: 400, body: "y" }, {}).body).toBe("y");
});

test("a change can't change what it's given", () => {
  const body = { values: { weight: 1 } };
  const careless = reshaped({
    report: reported(1480),
    recheck: simulated,
    pushes: { [READINGS]: { change: (sent) => Object.assign(sent.values, { weight: 2 }), schema: {} } },
  });
  expect(new Deviations([careless], []).toReal(READINGS, { body }, {}).body).toEqual({ weight: 2 });
  expect(body).toEqual({ values: { weight: 1 } });
});

test("two can't reshape the same message", () => {
  const one = () =>
    reshaped({ report, recheck: simulated, pushes: { [READINGS]: { change: () => null, schema: {} } } });
  expect(() => new Deviations([one(), one()], [])).toThrow(`Two deviations both reshape ${READINGS}`);
});

test("one that isn't on can't be turned off", () => {
  expect(() => new Deviations([], [localTimes({ report, recheck: simulated, covers: [READINGS] })])).toThrow(
    "Can't turn off",
  );
});

test("a schema with a mistake in it is refused at once", () => {
  const typo = reshaped({
    report,
    recheck: simulated,
    pushes: { [READINGS]: { change: () => null, schema: { tpye: "string" } } },
  });
  expect(() => new Deviations([typo], [])).toThrow("tpye");
});

test("the compiler refuses a gap where it doesn't belong", () => {
  const failed = gap({
    report,
    recheck: simulated,
    covers: [EXECUTE],
    status: 500,
    change: (message: string) => message,
    schema: {},
  });
  const routes: Service<typeof EXECUTE, never>["routes"] = { [EXECUTE]: () => unspecified(failed, "x") };
  const wrong: Service<typeof LIST, never>["routes"] = {
    // @ts-expect-error -- it's for another route
    [LIST]: () => unspecified(failed, "x"),
  };
  // @ts-expect-error -- it needs to be told the message
  const untold = () => unspecified(failed);
  // @ts-expect-error -- a route's needs a status
  const noStatus = () => gap({ report, recheck: simulated, covers: [EXECUTE], change: () => null, schema: {} });
  const base = { report, recheck: simulated, covers: [READINGS], change: () => null, schema: {} } as const;
  // @ts-expect-error -- a channel has none
  const withStatus = () => gap({ ...base, status: 500 });
  // @ts-expect-error -- it has to say whether it's been reported
  const noReport = () => reshaped({ recheck: simulated, pushes: {} });
  // @ts-expect-error -- it has to say how we'd notice that it's gone
  const noRecheck = () => reshaped({ report, pushes: {} });
  expect([routes, wrong, untold, noStatus, withStatus, noReport, noRecheck]).toHaveLength(7);
});
