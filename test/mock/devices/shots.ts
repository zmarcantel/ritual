import type { ShotStateEvent, ShotStateEventDecisionKind } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import { TICK_SECONDS } from "./espresso.ts";
import type { MockMachine } from "./machine.ts";
import type { MockScale } from "./scale.ts";
import type { Service } from "../server/service.ts";
import { grams, seconds, type Grams, type Millis } from "../server/units.ts";
import type { MockWorkflow } from "./workflow.ts";

type C = "ws/v1/machine/shotState";

/**
 * How much Decaid does itself during a shot:
 *
 * - `full`: nothing, so nothing stops a DE1 at the target weight.
 * - `tracking`: it follows the shot, and stops a DE1 at the target weight.
 * - `disabled`, the default: the same, but it also puts its own screen over the skin, which this mock can't show.
 */
export type GatewayMode = "full" | "tracking" | "disabled";

/** Why Decaid did something. The spec leaves these open, but these are the ones it knows. */
type Reason =
  | "targetWeight"
  | "targetVolume"
  | "apiStop"
  | "machineEnded"
  | "profileAdvance"
  | "profileSkip"
  | "error"
  | "noScale"
  | "disconnected"
  | "stoppingBackstop";

/** The shot that Decaid is following. */
interface Shot {
  readonly id: string;
  state: "preheating" | "pouring" | "stopping" | "finished";
  /** Once the scale is lost, it isn't used again for this shot, even if it comes back. */
  scaleLost: boolean;
  readonly hadScale: boolean;
  frame: number;
  /** In ml, from the step where the profile starts counting. */
  volume: number;
  readonly skipped: Set<number>;
  stoppedAt: Millis;
  settled: number;
}

/** The same as `weightFlowMultiplier`, for a target volume. */
const LOOKS_AHEAD = 1;
/** A stopped shot is finished after this many ticks without flow. */
const SETTLED_AFTER = 10;
const SETTLED_FLOW = 0.4;
const SETTLES_WITHIN = seconds(4);
/** A request to stop counts as the reason for this long. */
const STOP_REQUEST_COUNTS_FOR = seconds(5);

/** The part of Decaid that follows a shot. It tares the scale, and stops a DE1, which can't stop at a weight itself. */
export class MockShots implements Service<never, C> {
  readonly state: {
    gatewayMode: GatewayMode;
    /** Whether it refuses to make a shot without a scale. */
    blockOnNoScale: boolean;
    shot: Shot | undefined;
    /** Whether a skin can't zero the scale while it follows one. */
    blockTareDuringShot: boolean;
    /** It stops this many seconds of flow before the target, because the cup still fills. */
    weightFlowMultiplier: number;
    /** The same for hot water, and whether it's stopped by weight at all. */
    hotWaterFlowMultiplier: number;
    stopHotWaterAtWeight: boolean;
  } = {
    gatewayMode: "disabled",
    blockOnNoScale: false,
    shot: undefined,
    blockTareDuringShot: false,
    weightFlowMultiplier: 1,
    hotWaterFlowMultiplier: 0.3,
    stopHotWaterAtWeight: true,
  };
  readonly routes = {};
  /** Decaid saves it then, unless it was given up before the first water. */
  onFinished: (id: string, weight: Grams | undefined) => void = () => {};
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;
  readonly #scale: MockScale;
  readonly #workflow: MockWorkflow;
  #count = 0;
  #wasBrewing = false;
  #last: ShotStateEvent;
  #unsent: ShotStateEvent[] = [];

  constructor(clock: VirtualClock, machine: MockMachine, scale: MockScale, workflow: MockWorkflow) {
    this.#clock = clock;
    this.#machine = machine;
    this.#scale = scale;
    this.#workflow = workflow;
    this.#last = this.#describe("state");
    machine.refuses = (wanted) => wanted === "espresso" && this.#isBlocked;
  }

  get #isBlocked(): boolean {
    const beverage = this.#workflow.state.current.profile.beverage_type;
    const needsNone = beverage === "cleaning" || beverage === "calibrate";
    return this.state.blockOnNoScale && !this.#scale.state.connected && !needsNone;
  }

  /** A new listener is told the last thing that happened, however long ago. */
  readonly channels: Service<never, C>["channels"] = { "ws/v1/machine/shotState": { greet: () => this.#last } };

  emit: Service<never, C>["emit"] = (_, publish) => {
    for (const event of this.#unsent.splice(0)) publish("ws/v1/machine/shotState", event);
  };

  tick(now: Millis): void {
    const { connected } = this.#machine.state;
    const isBrewing = connected && this.#machine.status.state === "espresso";
    const hasStarted = isBrewing && !this.#wasBrewing;
    this.#wasBrewing = isBrewing;

    const { shot, gatewayMode } = this.state;
    if (shot && !connected) {
      this.#decide("terminal", "disconnected", "Shot tracking torn down mid-shot");
      return this.#forget();
    }
    if (shot) return this.#follow(shot, now);
    if (hasStarted && gatewayMode !== "full") this.#start();
  }

  #start(): void {
    if (this.#isBlocked) {
      this.#decide("abort", "noScale", "No scale connected, blocking shot");
      return this.#machine.stop();
    }
    const hadScale = this.#scale.state.connected;
    if (hadScale) {
      this.#scale.tare();
      this.#scale.resetTimer();
    }
    this.state.shot = {
      id: `shot-${++this.#count}`,
      state: "preheating",
      scaleLost: false,
      hadScale,
      frame: 0,
      volume: 0,
      skipped: new Set(),
      stoppedAt: this.#clock.now,
      settled: 0,
    };
    this.#report("state");
  }

  #follow(shot: Shot, now: Millis): void {
    if (shot.hadScale && !this.#scale.state.connected) shot.scaleLost = true;
    const { state, substate } = this.#machine.status;

    if (state === "error" && shot.state !== "finished") {
      this.#decide("terminal", "error", `Machine entered error state (${substate})`);
      return this.#moveTo(shot, "finished");
    }
    switch (shot.state) {
      case "preheating":
        if (state !== "espresso" || substate === "pouringDone") {
          this.#decide("abort", this.#whyItStopped(now), "Shot aborted during preheat, before the pour began");
          return this.#forget();
        }
        if (substate !== "preinfusion" && substate !== "pouring") return;
        if (this.#usesScale(shot)) this.#scale.startTimer();
        return this.#moveTo(shot, "pouring");
      case "pouring":
        return this.#pour(shot, now);
      case "stopping": {
        const isStill = Math.abs(this.#scale.weightFlow) < SETTLED_FLOW;
        shot.settled = isStill ? shot.settled + 1 : 0;
        const isLate = now - shot.stoppedAt >= SETTLES_WITHIN;
        if (shot.settled < SETTLED_AFTER && !isLate) return;
        if (shot.settled < SETTLED_AFTER) this.#decide("finalize", "stoppingBackstop", "Stopping backstop fired.");
        return this.#moveTo(shot, "finished");
      }
      case "finished":
        return this.#forget();
    }
  }

  #pour(shot: Shot, now: Millis): void {
    const { state, substate } = this.#machine.status;
    if (state !== "espresso" || substate === "pouringDone") {
      const reason = this.#whyItStopped(now);
      const details =
        reason === "apiStop" ? "Shot stopped via REST API request" : `Machine reported shot end (${substate})`;
      return this.#stop(shot, now, reason, details);
    }

    const { profile, context } = this.#workflow.state.current;
    const { profileFrame } = this.#machine.readings;
    for (; shot.frame < profileFrame; shot.frame++) {
      if (shot.skipped.has(shot.frame)) continue;
      const data = { fromFrame: shot.frame, toFrame: shot.frame + 1 };
      const details = `Firmware advanced from frame ${shot.frame} to ${shot.frame + 1}`;
      this.#decide("advance", "profileAdvance", details, data);
    }
    if (profileFrame >= profile.target_volume_count_start) shot.volume += this.#machine.flow * TICK_SECONDS;

    const stopsItself = this.#machine.model === "Bengle";
    if (this.#usesScale(shot)) {
      const projectedWeight = grams(this.#scale.weight + this.#scale.weightFlow * this.state.weightFlowMultiplier);
      this.#skipStepAtWeight(shot, projectedWeight, profile.steps[profileFrame]?.weight ?? 0);
      const targetYield = context.targetYield ?? 0;
      if (!stopsItself && targetYield > 0 && projectedWeight >= targetYield) {
        this.#machine.stop();
        const details = `Target weight ${targetYield}g reached (projected: ${projectedWeight}). Stopping shot.`;
        this.#stop(shot, now, "targetWeight", details, { targetYield, projectedWeight });
      }
      return;
    }
    // Without a scale, the water that has gone through is the next best thing.
    const targetVolume = context.targetWaterVolume ?? profile.target_volume ?? 0;
    const projectedVolume = shot.volume + this.#machine.flow * LOOKS_AHEAD;
    if (stopsItself || targetVolume <= 0 || projectedVolume <= targetVolume) return;
    this.#machine.stop();
    const details = `Target volume ${targetVolume}ml reached (projected: ${projectedVolume}). Stopping shot.`;
    this.#stop(shot, now, "targetVolume", details, { targetVolume, projectedVolume });
  }

  /** A step can end at a weight. The machine doesn't know about that, so Decaid makes it skip to the next. */
  #skipStepAtWeight(shot: Shot, projectedWeight: Grams, stepExitWeight: number): void {
    const { frame } = shot;
    if (stepExitWeight <= 0 || projectedWeight < stepExitWeight || shot.skipped.has(frame)) return;
    shot.skipped.add(frame);
    this.#machine.request("skipStep");
    const details = `Step weight ${stepExitWeight}g reached (projected: ${projectedWeight}), skipping frame ${frame}`;
    this.#decide("advance", "profileSkip", details, { frame, stepExitWeight, projectedWeight });
  }

  #stop(shot: Shot, now: Millis, reason: Reason, details: string, data?: Record<string, number>): void {
    this.#decide("stop", reason, details, data);
    this.#scale.stopTimer();
    shot.stoppedAt = now;
    // With nothing on the scale to wait for, it's finished at once.
    this.#moveTo(shot, this.#usesScale(shot) && this.#scale.weight > 0 ? "stopping" : "finished");
  }

  #whyItStopped(now: Millis): Reason {
    const { stopRequestedAt } = this.#machine;
    this.#machine.stopRequestedAt = undefined;
    const wasAsked = stopRequestedAt !== undefined && now - stopRequestedAt <= STOP_REQUEST_COUNTS_FOR;
    return wasAsked ? "apiStop" : "machineEnded";
  }

  #usesScale(shot: Shot): boolean {
    return shot.hadScale && !shot.scaleLost && !this.#scale.state.isQuiet;
  }

  #moveTo(shot: Shot, state: Shot["state"]): void {
    shot.state = state;
    if (state === "finished") this.onFinished(shot.id, this.#usesScale(shot) ? this.#scale.weight : undefined);
    this.#report("state");
  }

  #forget(): void {
    this.state.shot = undefined;
    this.#report("state");
  }

  #decide(kind: ShotStateEventDecisionKind, reason: Reason, details: string, data?: Record<string, number>): void {
    this.#report(kind === "terminal" ? "terminal" : "decision", { kind, reason, details, data: data ?? null });
  }

  #report(event: ShotStateEvent["event"], decision: ShotStateEvent["decision"] = null): void {
    this.#last = this.#describe(event, decision);
    this.#unsent.push(this.#last);
  }

  #describe(event: ShotStateEvent["event"], decision: ShotStateEvent["decision"] = null): ShotStateEvent {
    const { shot } = this.state;
    const { state, substate } = this.#machine.status;
    return {
      event,
      timestamp: this.#clock.timestamp,
      shotId: shot?.id ?? null,
      state: shot?.state ?? "idle",
      machineState: state,
      machineSubstate: substate,
      profileFrame: shot ? this.#machine.readings.profileFrame : null,
      scaleConnected: this.#scale.state.connected,
      scaleLost: shot?.scaleLost ?? false,
      machineHasAutonomousSAW: this.#machine.model === "Bengle",
      decision,
    };
  }
}
