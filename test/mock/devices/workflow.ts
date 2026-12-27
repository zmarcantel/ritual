import { createHash } from "node:crypto";
import type { WorkflowContext, WorkflowRequest } from "../../../.decaid/rest.ts";
import { DEFAULT_PROFILE, type MockMachine } from "./machine.ts";
import type { AppEventEnvelope } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import { grams, mlPerSecond } from "../server/units.ts";

type R = "GET /api/v1/workflow" | "PUT /api/v1/workflow";
type C = "ws/v1/app/events";
type Workflow = Omit<Required<WorkflowRequest>, "machine" | "profileHash">;

/** Below this, Decaid takes steam to be off. */
const LEAST_STEAM_TEMPERATURE = 135;

/** What Decaid is set to make next: the profile, the dose, the target weight and so on. It passes it on to the machine. */
export class MockWorkflow implements Service<R, C> {
  readonly state: { current: Workflow } = {
    current: {
      name: "Workflow",
      description: "Description",
      profile: DEFAULT_PROFILE,
      context: { targetDoseWeight: 18, targetYield: 36 },
      steamSettings: { targetTemperature: 150, duration: 50, flow: 0.8, stopAtTemperature: 0 },
      hotWaterData: { targetTemperature: 75, duration: 30, volume: 50, flow: 10 },
      rinseData: { targetTemperature: 90, duration: 10, flow: 6 },
    },
  };
  /** Decaid announces all sorts of things on this channel. The mock only announces changes to the workflow. */
  readonly channels: Service<R, C>["channels"] = {
    "ws/v1/app/events": { greet: () => this.#announce("workflow.snapshot") },
  };
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  #revision = 0;
  #announced = 0;

  constructor(clock: VirtualClock, machine: MockMachine) {
    this.#clock = clock;
    this.#machine = machine;
    this.#applyToMachine();
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/workflow": () => ({ status: 200, body: this.#body }),
    "PUT /api/v1/workflow": ({ body }, publish) => {
      // `machine` is only for shots that are saved.
      const { machine: _, ...patch } = body;
      const merged = merge(this.state.current, patch) as Workflow;
      this.state.current = { ...merged, context: withoutNulls(merged.context) };
      this.#applyToMachine();
      this.#revision++;
      publish("ws/v1/app/events", this.#announce("workflow.updated"));
      return { status: 200, body: this.#body };
    },
  };

  #announce(event: "workflow.snapshot" | "workflow.updated"): AppEventEnvelope {
    const data = { revision: this.#revision, workflow: { ...this.#body } };
    // A UUID, because Decaid's are, but the same ones each time.
    const id = `00000000-0000-4000-8000-${String(++this.#announced).padStart(12, "0")}`;
    return { version: 1, id, event, timestamp: this.#clock.timestamp, data };
  }

  get #body(): WorkflowRequest {
    const { current } = this.state;
    // Made from the same parts as Decaid's, but Decaid writes its numbers another way, so its hashes differ from these.
    const { title: _, author: __, notes: ___, ...rest } = current.profile;
    const hash = createHash("sha256")
      .update(JSON.stringify(sorted(rest)))
      .digest("hex");
    return { ...current, profileHash: `profile:${hash.slice(0, 20)}` };
  }

  #applyToMachine(): void {
    const { profile, context, steamSettings, hotWaterData, rinseData } = this.state.current;
    const { state } = this.#machine;
    state.profile = profile;
    state.stopAtWeight = grams(context.targetYield ?? 0);
    state.shotSettings = {
      ...state.shotSettings,
      targetSteamTemp: steamSettings.targetTemperature < LEAST_STEAM_TEMPERATURE ? 0 : steamSettings.targetTemperature,
      targetSteamDuration: steamSettings.duration,
      targetHotWaterTemp: hotWaterData.targetTemperature,
      // Decaid writes it to the machine as one byte, without a word about what doesn't fit.
      targetHotWaterVolume: hotWaterData.volume % 256,
      targetHotWaterDuration: hotWaterData.duration,
    };
    state.steamFlow = mlPerSecond(steamSettings.flow);
    state.hotWaterFlow = mlPerSecond(hotWaterData.flow);
    state.flush = { flow: mlPerSecond(rinseData.flow), duration: rinseData.duration };
  }
}

/** Objects are merged, and anything else is replaced, lists too. */
export function merge(old: unknown, patch: unknown): unknown {
  if (patch === undefined) return old;
  if (!isObject(old) || !isObject(patch)) return patch;
  const keys = new Set([...Object.keys(old), ...Object.keys(patch)]);
  return Object.fromEntries([...keys].map((key) => [key, merge(old[key], patch[key])]));
}

/** Decaid leaves out what has been cleared. */
function withoutNulls(context: WorkflowContext): WorkflowContext {
  return Object.fromEntries(Object.entries(context).filter(([, value]) => value !== null));
}

function sorted(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sorted);
  if (!isObject(node)) return node;
  const byKey = Object.entries(node).toSorted(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(byKey.map(([key, value]) => [key, sorted(value)]));
}

function isObject(node: unknown): node is Record<string, unknown> {
  return typeof node === "object" && node !== null && !Array.isArray(node);
}
