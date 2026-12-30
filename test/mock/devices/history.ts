import type { ShotRecord, ShotRecordSummary } from "../../../.decaid/rest.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import type { Grams } from "../server/units.ts";
import type { MockCoffees } from "./coffees.ts";
import { merge, type MockWorkflow } from "./workflow.ts";

type R = "GET /api/v1/shots" | "GET /api/v1/shots/{id}" | "PUT /api/v1/shots/{id}";

/** The shots that Decaid has saved. What was measured is made up, and a little different for each. */
export class MockHistory implements Service<R, never> {
  readonly state = { shots: new Map<string, ShotRecordSummary>() };
  readonly channels = {};
  readonly #clock: VirtualClock;
  readonly #workflow: MockWorkflow;
  readonly #coffees: MockCoffees;

  constructor(clock: VirtualClock, workflow: MockWorkflow, coffees: MockCoffees) {
    this.#clock = clock;
    this.#workflow = workflow;
    this.#coffees = coffees;
  }

  /** What Decaid does when a shot is finished, with whatever it's set to make by then. */
  save(id: string, weight: Grams | undefined): void {
    const { profile } = this.#workflow.state.current;
    if (profile.beverage_type === "cleaning" || profile.beverage_type === "calibrate") return;
    const dose = this.#workflow.state.current.context.targetDoseWeight;
    this.add({
      id,
      annotations: {
        ...(dose ? { actualDoseWeight: dose } : {}),
        ...(weight === undefined ? {} : { actualYield: Math.round(weight * 10) / 10 }),
      },
    });
  }

  /** Adds one from before. What isn't given is as it's set now. */
  add(shot: Partial<ShotRecordSummary> & { readonly id: string }): void {
    const { timestamp } = this.#clock;
    const workflow = structuredClone(this.#workflow.state.current);
    this.state.shots.set(shot.id, { timestamp, createdAt: timestamp, updatedAt: timestamp, workflow, ...shot });
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/shots": ({ query = {} }) => {
      const { limit = 20, offset = 0, beanId, coffeeName, coffeeRoaster } = query;
      const bags = new Set(
        [...this.#coffees.state.batches.values()].filter((bag) => bag.beanId === beanId).map(({ id }) => id),
      );
      const all = [...this.state.shots.values()]
        .filter(({ workflow }) => {
          const { beanBatchId, coffeeName: name, coffeeRoaster: roaster } = workflow?.context ?? {};
          return (
            (beanId === undefined || bags.has(beanBatchId ?? "")) &&
            (coffeeName === undefined || name === coffeeName) &&
            (coffeeRoaster === undefined || roaster === coffeeRoaster)
          );
        })
        .sort((a, b) => Date.parse(b.timestamp ?? "") - Date.parse(a.timestamp ?? ""));
      return { status: 200, body: { items: all.slice(offset, offset + limit), total: all.length, limit, offset } };
    },
    "GET /api/v1/shots/{id}": ({ params }) => {
      const shot = this.state.shots.get(params.id);
      if (!shot) return { status: 404, body: { error: "Shot not found" } };
      return { status: 200, body: { ...shot, measurements: measured(shot) } satisfies ShotRecord };
    },
    "PUT /api/v1/shots/{id}": ({ params, body }) => {
      const before = this.state.shots.get(params.id);
      if (!before) return { status: 404, body: { error: "Shot not found" } };
      const after = merge(before, { ...body, updatedAt: this.#clock.timestamp }) as ShotRecordSummary;
      this.state.shots.set(params.id, after);
      return { status: 200, body: { ...after, measurements: [] } satisfies ShotRecord };
    },
  };
}

/** Four times a second, for half a minute: a soak, a rise to about 9 bar, and a slow fall. The cup fills once there's pressure. */
function measured({
  id = "",
  timestamp = "",
  annotations,
}: ShotRecordSummary): NonNullable<ShotRecord["measurements"]> {
  const differs = Array.from(id).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 101, 7) / 101;
  const begin = Date.parse(timestamp);
  const inCup = annotations?.actualYield;
  return Array.from({ length: 120 }, (_, index) => {
    const seconds = index / 4;
    const rise = Math.min(1, Math.max(0, (seconds - 6 - 3 * differs) / 4));
    const at = new Date(begin + seconds * 1000).toISOString();
    return {
      ...(inCup ? { scale: { timestamp: at, weight: (inCup * Math.max(0, index - 40)) / 79, weightFlow: 1.5 } } : {}),
      machine: {
        timestamp: at,
        state: { state: "espresso", substate: rise > 0 ? "pouring" : "preinfusion" },
        pressure: 2 * Math.min(1, seconds / 4) + rise * (6.5 + differs - seconds / 12),
        flow: rise > 0 ? 1.2 + seconds / 25 : 4,
      },
    };
  });
}
