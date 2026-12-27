import type { DisplayState } from "../../../.decaid/rest.ts";
import type { Service } from "../server/service.ts";
import type { MockMachine } from "./machine.ts";

type R =
  | "GET /api/v1/display"
  | "PUT /api/v1/display/brightness"
  | "POST /api/v1/display/wakelock"
  | "DELETE /api/v1/display/wakelock";

/** The tablet's screen, as far as Decaid manages it. */
export class MockDisplay implements Service<R, never> {
  /** At 100, it's up to the tablet. */
  readonly state = { brightness: 100, isKeptOn: false };
  readonly #machine: MockMachine;
  #beforeSleep = 100;

  constructor(machine: MockMachine) {
    this.#machine = machine;
  }

  readonly channels = {};
  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/display": () => ({ status: 200, body: this.#now }),
    "PUT /api/v1/display/brightness": ({ body: { brightness } }) => {
      this.state.brightness = brightness;
      return { status: 200, body: this.#now };
    },
    "POST /api/v1/display/wakelock": () => {
      this.state.isKeptOn = true;
      return { status: 200, body: this.#now };
    },
    "DELETE /api/v1/display/wakelock": () => {
      this.state.isKeptOn = false;
      return { status: 200, body: this.#now };
    },
  };

  /** Decaid goes back to what it was when the machine wakes, but only from 0. */
  tick(): void {
    if (!this.#machine.state.connected) return;
    const { brightness } = this.state;
    if (this.#machine.status.state === "sleeping") {
      if (brightness > 0) this.#beforeSleep = brightness;
    } else if (brightness === 0) this.state.brightness = this.#beforeSleep;
  }

  get #now(): DisplayState {
    const { brightness, isKeptOn } = this.state;
    return {
      // A setting of Decaid's keeps it on anyway, unless somebody turns that off.
      wakeLockEnabled: true,
      wakeLockOverride: isKeptOn,
      brightness,
      requestedBrightness: brightness,
      lowBatteryBrightnessActive: false,
      platformSupported: { brightness: true, wakeLock: true },
    };
  }
}
