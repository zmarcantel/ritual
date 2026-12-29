import type { Service } from "../server/service.ts";
import type { MockCoffees } from "./coffees.ts";
import type { MockHistory } from "./history.ts";

type R = "GET /api/v1/plugins" | "GET /api/v1/plugins/{id}/settings" | "GET /api/v1/plugins/{id}/{endpoint}";

const DYE2 = "dye2.reaplugin";
const VISUALIZER = "visualizer.reaplugin";

interface VisualizerSettings {
  readonly AutoUpload?: boolean;
  readonly LengthThreshold?: number;
  readonly Username?: string;
  /** Decaid never says more about it. */
  readonly Password?: { readonly isSet: boolean };
}

/** The plugins that come with Decaid. DYE2 matters to Ritual because it counts bags down too, and Visualizer because it uploads shots. */
export class MockPlugins implements Service<R, never> {
  readonly state: {
    dye2: { isLoaded: boolean; settings: { decrementBatchWeight?: boolean } };
    /** Without an account it uploads nothing. A test says itself when a shot has arrived. */
    visualizer: { isLoaded: boolean; settings: VisualizerSettings; lastUpload: string | null };
  } = {
    // As in a new Decaid.
    dye2: { isLoaded: true, settings: {} },
    visualizer: { isLoaded: true, settings: {}, lastUpload: null },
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
      body: [
        { id: DYE2, name: "Streamline/DYE2", version: "0.1.48", loaded: this.state.dye2.isLoaded },
        { id: VISUALIZER, name: "Visualizer upload", version: "1.5.11", loaded: this.state.visualizer.isLoaded },
      ],
    }),
    "GET /api/v1/plugins/{id}/settings": ({ params }) => ({
      status: 200,
      body:
        params.id === DYE2
          ? this.state.dye2.settings
          : params.id === VISUALIZER
            ? { ...this.state.visualizer.settings }
            : {},
    }),
    "GET /api/v1/plugins/{id}/{endpoint}": ({ params }) => {
      const { isLoaded, lastUpload } = this.state.visualizer;
      const isKnown = params.id === VISUALIZER && params.endpoint === "lastUpload" && isLoaded;
      return isKnown
        ? pluginSays(200, { reaId: lastUpload, visId: lastUpload && `v-${lastUpload}` })
        : pluginSays(404, { error: "Endpoint not found" });
    },
  };
}

/** Each plugin defines its own answers, so the spec leaves them open, and their type is empty. */
const pluginSays = (status: 200 | 404, body: object) => ({ status, body: body as unknown as void });
