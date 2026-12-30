import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";
import { grams, seconds, type Millis } from "../server/units.ts";
import type { MockMachine } from "./machine.ts";
import type { MockScale } from "./scale.ts";
import type { MockShots } from "./shots.ts";
import type { MockWorkflow } from "./workflow.ts";

/** It doesn't trust the scale until it's been zeroed, and that has settled. */
const TARE_SETTLES = seconds(0.6);
const COUNTS_AS_TARED = 3;

/**
 * The part of Decaid that stops hot water: it tares the scale, and then takes the volume that's set for grams. Without a scale,
 * only the machine's own count is left.
 */
export class MockHotWater implements Service<never, never> {
  readonly state: { pour: { readonly tareAsked: Millis; readonly target: number; isTared: boolean } | undefined } = {
    pour: undefined,
  };
  readonly routes = {};
  readonly channels = {};
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  readonly #scale: MockScale;
  readonly #workflow: MockWorkflow;
  readonly #shots: MockShots;
  #hasStopped = false;

  constructor(clock: VirtualClock, machine: MockMachine, scale: MockScale, workflow: MockWorkflow, shots: MockShots) {
    this.#clock = clock;
    this.#machine = machine;
    this.#scale = scale;
    this.#workflow = workflow;
    this.#shots = shots;
  }

  tick(now: Millis): void {
    if (this.#machine.status.state !== "hotWater") {
      this.state.pour = undefined;
      this.#hasStopped = false;
      return;
    }
    const { gatewayMode, stopHotWaterAtWeight } = this.#shots.state;
    if (!this.#scale.state.connected || gatewayMode === "full" || !stopHotWaterAtWeight) {
      this.state.pour = undefined;
      return;
    }
    const target = this.#workflow.state.current.hotWaterData.volume;
    if (!this.state.pour && target > 0) {
      this.#scale.tare();
      this.state.pour = { tareAsked: this.#clock.now, target, isTared: false };
    }
    const { pour } = this.state;
    if (!pour || this.#hasStopped || this.#scale.state.isQuiet) return;
    if (this.#scale.weight <= COUNTS_AS_TARED) pour.isTared = true;
    if (!pour.isTared || now - pour.tareAsked < TARE_SETTLES) return;
    const ahead = Math.max(0, this.#scale.weightFlow) * this.#shots.state.hotWaterFlowMultiplier;
    const projected = grams(this.#scale.weight + ahead);
    if (projected < pour.target) return;
    this.#hasStopped = true;
    this.#machine.stop();
  }
}
