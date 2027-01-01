import type { ReaSettingsScalePowerMode } from "../../../.decaid/rest.ts";
import { TICK, type VirtualClock } from "../server/clock.ts";
import { unspecified } from "../faults/deviation.ts";
import { unknownScalesChannel } from "../faults/deviations.ts";
import { TICK_SECONDS } from "./espresso.ts";
import type { MockMachine } from "./machine.ts";
import type { Service } from "../server/service.ts";
import { grams, gramsPerSecond, millis, type Grams, type GramsPerSecond, type Millis } from "../server/units.ts";

type R =
  | "GET /api/v1/scale/info"
  | "PUT /api/v1/scale/tare"
  | "PUT /api/v1/scales/{id}/tare"
  | "PUT /api/v1/scale/timer/start"
  | "PUT /api/v1/scale/timer/stop"
  | "PUT /api/v1/scale/timer/reset";
type C = "ws/v1/scale/snapshot" | "ws/v1/scales/{id}/snapshot";

/** Decaid's own simulated scale reports as often. */
const REPORTS_EVERY = millis(200);
/** The flow is how much heavier it got in this time. */
const FLOW_WINDOW = millis(600);

/** After waking up, Decaid waits 3 seconds before it looks for the scale. With finding it, it was this long in a real one. */
const BACK_AFTER = millis(3_200);

const NO_SCALE = { status: 500, body: { error: "DeviceNotConnectedException: scale not connected" } } as const;

const BLOCKED = {
  status: 400,
  body: { type: "block_tare_during_shot", details: "A shot is brewing" },
} as const;

/** The scale under the cup. */
export class MockScale implements Service<R, C> {
  readonly id: string;
  readonly state = {
    connected: true,
    /** Still connected, but it says nothing, as with a weak battery. */
    isQuiet: false,
    /** What Decaid does with it while the machine sleeps. */
    powerMode: "disconnect" as ReaSettingsScalePowerMode,
    /** An Acaia Lunar reports twice as often. */
    reportsEvery: REPORTS_EVERY as Millis,
    /** Everything on it, whatever it was tared at. */
    load: grams(0),
    /** In percent, or `null` if it doesn't say. */
    battery: 100 as number | null,
    /** `elapsed` is `null` until it's first started. */
    timer: { isRunning: false, elapsed: null as Millis | null },
  };
  #tare = grams(0);
  #history: { readonly at: Millis; readonly weight: Grams }[] = [];
  #wasConnected = true;
  /** Why it's gone, if that's because Decaid disconnected it. It only brings back what it sent away. */
  #away: { readonly type: "asleep" } | { readonly type: "awakeSince"; readonly at: Millis } | undefined;
  readonly #clock: VirtualClock;
  readonly #machine: MockMachine;

  constructor(clock: VirtualClock, machine: MockMachine, id = "mock-scale") {
    this.#clock = clock;
    this.#machine = machine;
    this.id = id;
  }

  get weight(): Grams {
    return grams(Math.round((this.state.load - this.#tare) * 10) / 10);
  }

  get weightFlow(): GramsPerSecond {
    const [first, last] = [this.#history[0], this.#history.at(-1)];
    if (!first || !last || first === last) return gramsPerSecond(0);
    return gramsPerSecond(Math.round(((last.weight - first.weight) / (last.at - first.at)) * 100_000) / 100);
  }

  /** Makes what's on it now count as nothing. */
  tare(): void {
    this.#tare = this.state.load;
    // Otherwise it would look like coffee flowing out of the cup.
    this.#history = [];
  }

  startTimer(): void {
    this.state.timer = { isRunning: true, elapsed: this.state.timer.elapsed ?? millis(0) };
  }
  stopTimer(): void {
    this.state.timer.isRunning = false;
  }
  resetTimer(): void {
    this.state.timer = { isRunning: false, elapsed: null };
  }

  tick(now: Millis): void {
    this.#followSleep(now);
    const { state } = this;
    state.load = grams(state.load + this.#machine.state.intoCup * TICK_SECONDS);
    if (state.timer.isRunning) state.timer.elapsed = millis((state.timer.elapsed ?? 0) + TICK);
    if (now % this.state.reportsEvery !== 0) return;
    this.#history.push({ at: now, weight: this.weight });
    this.#history = this.#history.filter(({ at }) => now - at <= FLOW_WINDOW);
  }

  /** Whether Decaid keeps a skin from zeroing it now. */
  isTareBlocked = () => false;

  /** Decaid disconnects the scale while the machine is asleep, to save its battery, unless somebody changed `scalePowerMode`. */
  #followSleep(now: Millis): void {
    // A Bengle has a scale of its own, and Decaid treats that in another way.
    if (this.#machine.model === "Bengle") return;
    const isAsleep = this.#machine.status.state === "sleeping";
    if (isAsleep && this.state.powerMode === "disconnect" && (this.state.connected || this.#away)) {
      this.state.connected = false;
      this.#away = { type: "asleep" };
    } else if (this.#away?.type === "asleep") {
      this.#away = { type: "awakeSince", at: now };
    } else if (this.#away?.type === "awakeSince" && now - this.#away.at >= BACK_AFTER) {
      this.state.connected = true;
      this.#away = undefined;
    }
  }

  #skinTares() {
    return this.isTareBlocked() ? BLOCKED : this.#command(() => this.tare());
  }

  #command(run: () => void) {
    if (!this.state.connected) return NO_SCALE;
    run();
    return { status: 200, body: undefined } as const;
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/scale/info": () => {
      if (!this.state.connected) return { status: 503, body: undefined };
      const { battery } = this.state;
      return { status: 200, body: { firmwareVersion: "1.0", ...(battery === null ? {} : { batteryLevel: battery }) } };
    },
    // Without a scale, the spec also has a 404 for this, but Decaid never sends it.
    "PUT /api/v1/scale/tare": () => this.#skinTares(),
    "PUT /api/v1/scales/{id}/tare": ({ params: { id } }) =>
      this.#isHere(id) ? this.#skinTares() : { status: 404, body: undefined },
    "PUT /api/v1/scale/timer/start": () => this.#command(() => this.startTimer()),
    "PUT /api/v1/scale/timer/stop": () => this.#command(() => this.stopTimer()),
    "PUT /api/v1/scale/timer/reset": () => this.#command(() => this.resetTimer()),
  };

  // Both stay open without a scale, and say when it comes and goes.
  readonly channels: Service<R, C>["channels"] = {
    "ws/v1/scale/snapshot": { greet: () => ({ status: this.state.connected ? "connected" : "disconnected" }) },
    "ws/v1/scales/{id}/snapshot": {
      greet: ({ id }) => (this.#isHere(id) ? { status: "connected" } : unspecified(unknownScalesChannel, id)),
    },
  };

  #isHere(id: string): boolean {
    return this.state.connected && id === this.id;
  }

  emit: Service<R, C>["emit"] = (now, publish) => {
    const { connected, battery, timer } = this.state;
    const { id, weight } = this;
    if (connected !== this.#wasConnected) {
      this.#wasConnected = connected;
      const status = { status: connected ? "connected" : "disconnected" } as const;
      publish("ws/v1/scale/snapshot", status);
      publish("ws/v1/scales/{id}/snapshot", status, { id });
    }
    if (!connected || this.state.isQuiet || now % this.state.reportsEvery !== 0) return;

    const { timestamp } = this.#clock;
    const timerValue = timer.elapsed;
    publish("ws/v1/scale/snapshot", { timestamp, weight, weightFlow: this.weightFlow, battery, timerValue });
    // Only the scale itself is asked for its flow here, and most can't tell.
    const own = { timestamp, weight, batteryLevel: battery, timerValue, flow: null };
    publish("ws/v1/scales/{id}/snapshot", own, { id });
  };
}
