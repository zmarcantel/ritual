import type { PluginManifest } from "../../../.decaid/rest.ts";
import type { Service } from "../server/service.ts";
import type { MockCoffees } from "./coffees.ts";
import type { MockHistory } from "./history.ts";

type R =
  | "GET /api/v1/plugins"
  | "GET /api/v1/plugins/{id}/settings"
  | "POST /api/v1/plugins/{id}/settings"
  | "POST /api/v1/plugins/{id}/enable"
  | "POST /api/v1/plugins/{id}/disable"
  | "GET /api/v1/plugins/{id}/{endpoint}";

const DYE2 = "dye2.reaplugin";
const VISUALIZER = "visualizer.reaplugin";
const CALIBRATION = "auto-flow-cal.reaplugin";
const TIME_TO_READY = "time-to-ready.reaplugin";

/** What each says about itself. The words are like the real ones, but shorter. */
const MANIFESTS: readonly (PluginManifest & { readonly id: string })[] = [
  {
    id: VISUALIZER,
    name: "Visualizer upload",
    version: "1.5.11",
    description: "Uploads shots to Visualizer. Syncs what you edit there back.",
    settings: {
      Username: { type: "string", label: "Visualizer username" },
      Password: { type: "string", label: "Visualizer password", secure: true },
      AutoUpload: { type: "boolean", label: "Upload shots automatically", default: true },
      LengthThreshold: {
        type: "number",
        label: "Minimum shot length",
        description: "Only upload shots that are longer than the threshold (in seconds)",
        default: 5,
      },
    },
  },
  {
    id: DYE2,
    name: "Streamline/DYE2",
    version: "0.1.48",
    description: "Beans, grinders, and shot workflow for Decent Espresso. Track roast batches and freshness.",
    settings: { decrementBatchWeight: { type: "boolean", label: "Subtract dose from batch weight", default: true } },
  },
  {
    id: CALIBRATION,
    name: "Auto Flow Calibration",
    version: "2.1.1",
    description: "Helps the machine's flow estimate match your scale, with automatic calibration.",
    settings: { Enabled: { type: "boolean", label: "Enable flow calibration", default: false } },
  },
  { id: TIME_TO_READY, name: "Time To Ready", version: "1.0.6", description: "Reports how long until it's ready." },
];

interface VisualizerSettings {
  readonly AutoUpload?: boolean;
  readonly LengthThreshold?: number;
  readonly Username?: string;
  /** Decaid never says more about it. */
  readonly Password?: { readonly isSet: boolean };
}

interface Loaded {
  isLoaded: boolean;
  settings: object;
}

/** Some of the plugins that come with Decaid. DYE2 matters to Ritual because it counts bags down too, and Visualizer because it uploads shots. */
export class MockPlugins implements Service<R, never> {
  readonly state: {
    dye2: { isLoaded: boolean; settings: { decrementBatchWeight?: boolean } };
    /** Without an account it uploads nothing. A test says itself when a shot has arrived. */
    visualizer: { isLoaded: boolean; settings: VisualizerSettings; lastUpload: string | null };
    calibration: Loaded;
    timeToReady: Loaded;
  } = {
    // As in a new Decaid.
    dye2: { isLoaded: true, settings: {} },
    visualizer: { isLoaded: true, settings: {}, lastUpload: null },
    calibration: { isLoaded: true, settings: {} },
    timeToReady: { isLoaded: false, settings: {} },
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

  #find(id: string): Loaded {
    const { dye2, visualizer, calibration, timeToReady } = this.state;
    const plugin: Loaded | undefined = {
      [DYE2]: dye2,
      [VISUALIZER]: visualizer,
      [CALIBRATION]: calibration,
      [TIME_TO_READY]: timeToReady,
    }[id];
    if (!plugin) throw new Error(`The mock doesn't have the plugin ${id}.`);
    return plugin;
  }

  #turn(id: string, isLoaded: boolean) {
    this.#find(id).isLoaded = isLoaded;
    return { status: 200, body: {} } as const;
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/plugins": () => ({
      status: 200,
      body: MANIFESTS.map((manifest) => ({ ...manifest, loaded: this.#find(manifest.id).isLoaded })),
    }),
    "GET /api/v1/plugins/{id}/settings": ({ params }) => ({
      status: 200,
      body: { ...this.#find(params.id).settings },
    }),
    "POST /api/v1/plugins/{id}/settings": ({ params, body }) => {
      const plugin = this.#find(params.id);
      const schema = MANIFESTS.find(({ id }) => id === params.id)?.settings ?? {};
      const settings: Record<string, unknown> = { ...plugin.settings };
      for (const [key, value] of Object.entries(body)) {
        if (value === null) delete settings[key];
        else settings[key] = schema[key]?.secure ? { isSet: true } : value;
      }
      plugin.settings = settings;
      return { status: 200, body: settings };
    },
    "POST /api/v1/plugins/{id}/enable": ({ params }) => this.#turn(params.id, true),
    "POST /api/v1/plugins/{id}/disable": ({ params }) => this.#turn(params.id, false),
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
