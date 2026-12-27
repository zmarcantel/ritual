import type { ShotRecord, ShotRecordSummary } from "../../../.decaid/rest.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import type { Grams } from "../server/units.ts";
import type { MockCoffees } from "./coffees.ts";
import { merge, type MockWorkflow } from "./workflow.ts";

type R = "GET /api/v1/shots" | "PUT /api/v1/shots/{id}";

/** The shots that Decaid has saved. The mock leaves out what was measured. */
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
    "PUT /api/v1/shots/{id}": ({ params, body }) => {
      const before = this.state.shots.get(params.id);
      if (!before) return { status: 404, body: { error: "Shot not found" } };
      const after = merge(before, { ...body, updatedAt: this.#clock.timestamp }) as ShotRecordSummary;
      this.state.shots.set(params.id, after);
      return { status: 200, body: { ...after, measurements: [] } satisfies ShotRecord };
    },
  };
}
