import type { Service } from "../server/service.ts";
import type { MockCoffees } from "./coffees.ts";
import type { MockHistory } from "./history.ts";

type R = "GET /api/v1/plugins" | "GET /api/v1/plugins/{id}/settings";

const DYE2 = "dye2.reaplugin";

/** The plugins that come with Decaid. Only DYE2 matters to Ritual, because it counts bags down too. */
export class MockPlugins implements Service<R, never> {
  readonly state: { dye2: { isLoaded: boolean; settings: { decrementBatchWeight?: boolean } } } = {
    // As in a new Decaid.
    dye2: { isLoaded: true, settings: {} },
  };
  readonly channels = {};
  readonly #coffees: MockCoffees;
  readonly #history: MockHistory;

  constructor(coffees: MockCoffees, history: MockHistory) {
    this.#coffees = coffees;
    this.#history = history;
  }

  /** What DYE2 does once Decaid has saved a shot. */
  onShotStored(id: string): void {
    const { isLoaded, settings } = this.state.dye2;
    if (!isLoaded || settings.decrementBatchWeight === false) return;
    const shot = this.#history.state.shots.get(id);
    const { batches } = this.#coffees.state;
    const bag = batches.get(shot?.workflow?.context?.beanBatchId ?? "");
    const dose = shot?.annotations?.actualDoseWeight ?? shot?.workflow?.context?.targetDoseWeight;
    const left = bag?.weightRemaining ?? bag?.weight;
    if (!bag || !dose || typeof left !== "number") return;
    batches.set(bag.id, { ...bag, weightRemaining: Math.max(0, Math.round((left - dose) * 10) / 10) });
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/plugins": () => ({
      status: 200,
      body: [{ id: DYE2, name: "Streamline/DYE2", version: "0.1.48", loaded: this.state.dye2.isLoaded }],
    }),
    "GET /api/v1/plugins/{id}/settings": ({ params }) => ({
      status: 200,
      body: params.id === DYE2 ? this.state.dye2.settings : {},
    }),
  };
}
