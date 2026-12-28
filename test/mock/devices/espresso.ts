import type { Profile, ProfileStep, StepExitCondition } from "../../../.decaid/rest.ts";
import type { MachineSubstate } from "./machine-state.ts";
import { TICK } from "../server/clock.ts";
import { bar, millis, mlPerSecond, seconds, type Bar, type MlPerSecond } from "../server/units.ts";

// A shot, as the machine makes it: water goes through a puck of coffee, following the steps of a profile. It's simple,
// but it has what a real one shows: the puck soaks first, then pressure builds up, and coffee comes out.

/** The clock's tick, in seconds. */
export const TICK_SECONDS = TICK / 1_000;
/** Getting ready, and letting the pressure off at the end. */
const PREPARING = millis(500);
const ENDING = millis(300);

/**
 * How much water goes in before any coffee comes out, in ml. A real DE1 with 20g needs about 45, but then a shot takes longer than most
 * tests have use for.
 */
export const SOAKS_UP = 12;
/** In bar for each ml/s: with a soaked puck, 9 bar gives 2 ml/s. */
const SOAKED = 4.5;
const DRY = 0.3;
/** How much of the way to where they're going the flow and pressure get on each tick. */
const RESPONSE = 0.35;
const MOST_FLOW = 8;
const MOST_PRESSURE = 11;

type Phase = "preparing" | "running" | "ending";

export class Espresso {
  readonly #profile: Profile;
  readonly #soaksUp: number;
  #phase: Phase = "preparing";
  /** How long this phase has lasted, or while it's running, this step. */
  #elapsed = millis(0);
  #inPuck = 0;
  /** What the step before was aiming for, which a smooth step starts from. */
  #from = { flow: 0, pressure: 0 };

  /** The step it's at, from 0. */
  frame = 0;
  flow: MlPerSecond = mlPerSecond(0);
  pressure: Bar = bar(0);
  targetFlow: MlPerSecond = mlPerSecond(0);
  targetPressure: Bar = bar(0);

  constructor(profile: Profile, soaksUp = SOAKS_UP) {
    this.#profile = profile;
    this.#soaksUp = soaksUp;
  }

  get step(): ProfileStep {
    const step = this.#profile.steps[this.frame];
    if (!step) throw new Error(`${this.#profile.title} has no step ${this.frame}.`);
    return step;
  }

  get substate(): MachineSubstate {
    if (this.#phase === "preparing") return "preparingForShot";
    if (this.#phase === "ending") return "pouringDone";
    return this.frame < this.#profile.target_volume_count_start ? "preinfusion" : "pouring";
  }

  /** What comes out of the puck. */
  get output(): MlPerSecond {
    return this.#inPuck < this.#soaksUp ? mlPerSecond(0) : this.flow;
  }

  /** Lets the pressure off. The shot is over once `tick` says so. */
  stop(): void {
    if (this.#phase === "ending") return;
    this.#phase = "ending";
    this.#elapsed = millis(0);
    this.targetFlow = mlPerSecond(0);
    this.targetPressure = bar(0);
  }

  /** Goes to the next step, or ends the shot after the last. */
  skipStep(): void {
    if (this.#phase !== "running") return;
    this.#from = { flow: this.targetFlow, pressure: this.targetPressure };
    this.#elapsed = millis(0);
    if (this.frame < this.#profile.steps.length - 1) this.frame++;
    else this.stop();
  }

  /**
   * Moves on, and says whether the shot goes on. It stays in its first phase until the machine `isReady`. A higher
   * `resistance` is like a finer grind, and 1 is normal.
   */
  tick(isReady: boolean, resistance: number): boolean {
    this.#elapsed = millis(this.#elapsed + TICK);
    switch (this.#phase) {
      case "preparing":
        if (this.#elapsed >= PREPARING && isReady) {
          this.#phase = "running";
          this.#elapsed = millis(0);
        }
        return true;
      case "ending":
        this.#moveToward(0, 0);
        return this.#elapsed < ENDING;
      case "running":
        this.#brew(resistance);
        if (this.#elapsed >= seconds(this.step.seconds) || this.#mustLeave(this.step.exit)) this.skipStep();
        return true;
    }
  }

  #brew(resistance: number): void {
    const { step } = this;
    // A smooth step gets to its target only at its end.
    const progress = step.transition === "smooth" ? Math.min(this.#elapsed / seconds(step.seconds), 1) : 1;
    const soaked = Math.min(this.#inPuck / this.#soaksUp, 1);
    const barPerFlow = DRY + SOAKED * resistance * soaked ** 2;
    const limit = step.limiter && step.limiter.value > 0 ? step.limiter.value : Infinity;

    let flow: number;
    if (step.pump === "pressure") {
      const pressure = this.#from.pressure + ((step.pressure ?? 0) - this.#from.pressure) * progress;
      this.targetPressure = bar(pressure);
      this.targetFlow = mlPerSecond(0);
      flow = Math.min(pressure / barPerFlow, limit);
    } else {
      flow = this.#from.flow + ((step.flow ?? 0) - this.#from.flow) * progress;
      this.targetFlow = mlPerSecond(flow);
      this.targetPressure = bar(0);
      flow = Math.min(flow, limit / barPerFlow);
    }
    flow = Math.min(flow, MOST_FLOW, MOST_PRESSURE / barPerFlow);
    this.#moveToward(flow, flow * barPerFlow);
    this.#inPuck += this.flow * TICK_SECONDS;
  }

  #moveToward(flow: number, pressure: number): void {
    this.flow = mlPerSecond(this.flow + (flow - this.flow) * RESPONSE);
    this.pressure = bar(this.pressure + (pressure - this.pressure) * RESPONSE);
  }

  #mustLeave(exit: StepExitCondition | undefined): boolean {
    if (!exit || exit.value <= 0) return false;
    const measured = this[exit.type];
    return exit.condition === "over" ? measured >= exit.value : measured <= exit.value;
  }
}
