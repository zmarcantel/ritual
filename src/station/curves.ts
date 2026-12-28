import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import { numberOf } from "./number-of.ts";
import { toCurve, type Measured, type ShotCurve } from "./shot-curve.ts";

/** How the last shots went, for the patterns. */
export interface Curves {
  /** The newest is the last. `undefined` until Decaid has answered. */
  readonly all: readonly ShotCurve[] | undefined;
  /** For the last `count`. Decaid doesn't announce new ones, and only has to send those that weren't here yet. */
  ask(count: number): Promise<void>;
}

const isParts = (value: unknown): value is Partial<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

export function createCurves(transport: Transport): Curves {
  const [all, setAll] = createSignal<readonly ShotCurve[]>();
  /** `undefined` for one that isn't much of a shot. */
  let known = new Map<string, ShotCurve | undefined>();
  let isAsking = false;

  async function askFor(count: number): Promise<void> {
    const list = await transport.request("GET /api/v1/shots", { query: { limit: count } });
    const body: unknown = list.type === "ok" ? list.body : undefined;
    if (!isParts(body) || !Array.isArray(body.items)) return;
    const ids = body.items.flatMap((shot: unknown) => (isParts(shot) && typeof shot.id === "string" ? [shot.id] : []));
    const found = new Map<string, ShotCurve | undefined>();
    let isAnyNew = known.size !== ids.length;
    // One after another, because with its measurements a shot is a few hundred KB.
    for (const id of ids) {
      if (!known.has(id)) {
        isAnyNew = true;
        const answer = await transport.request("GET /api/v1/shots/{id}", { params: { id } });
        // It's asked again next time.
        if (answer.type !== "ok") continue;
        known.set(id, toCurve(measuredIn(answer.body)));
      }
      found.set(id, known.get(id));
    }
    known = found;
    if (isAnyNew || known.size === 0) {
      setAll([...found.values()].filter((curve) => curve !== undefined).reverse());
    }
  }
  return {
    get all() {
      return all();
    },
    async ask(count) {
      if (isAsking) return;
      isAsking = true;
      await askFor(count);
      isAsking = false;
    },
  };
}

function measuredIn(shot: unknown): readonly Measured[] {
  if (!isParts(shot) || !Array.isArray(shot.measurements)) return [];
  return shot.measurements.flatMap((each: unknown) => {
    const machine = isParts(each) && isParts(each.machine) ? each.machine : {};
    const at = typeof machine.timestamp === "string" ? Date.parse(machine.timestamp) : NaN;
    const [pressure, flow] = [numberOf(machine.pressure), numberOf(machine.flow)];
    return Number.isNaN(at) || pressure === undefined || flow === undefined ? [] : [{ at, pressure, flow }];
  });
}
