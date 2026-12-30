import type { ChargingState, ReaSettings } from "../../../.decaid/rest.ts";
import type { Service } from "../server/service.ts";
import type { MockScale } from "./scale.ts";
import type { MockShots } from "./shots.ts";

type R = "GET /api/v1/settings" | "POST /api/v1/settings";

/** What only has to be remembered here, because nothing in the mock goes by it. */
type Others = Required<
  Pick<
    ReaSettings,
    | "chargingMode"
    | "nightModeEnabled"
    | "nightModeSleepTime"
    | "nightModeMorningTime"
    | "lowBatteryBrightnessLimit"
    | "automaticUpdateCheck"
  >
>;

/** Decaid's settings. Decaid has many more, but these are the only ones that Ritual uses. */
export class MockSettings implements Service<R, never> {
  /** The part of Decaid that they're for, which has them. */
  readonly state: MockShots["state"];
  /** As in a new Decaid. */
  readonly others: Others = {
    chargingMode: "disabled",
    nightModeEnabled: false,
    nightModeSleepTime: 22 * 60,
    nightModeMorningTime: 7 * 60,
    lowBatteryBrightnessLimit: true,
    automaticUpdateCheck: true,
  };
  /** The tablet's battery. `null` on a computer. */
  battery: { percent: number; isCharging: boolean } | null = { percent: 80, isCharging: true };
  readonly #scale: MockScale;

  constructor(shots: MockShots, scale: MockScale) {
    this.state = shots.state;
    this.#scale = scale;
  }

  get #chargingState(): ChargingState | null {
    if (!this.battery) return null;
    const { chargingMode, nightModeEnabled } = this.others;
    return {
      mode: chargingMode,
      nightModeEnabled,
      currentPhase: "inactive",
      batteryPercent: this.battery.percent,
      usbChargerOn: this.battery.isCharging,
      isEmergency: false,
    };
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/settings": () => ({
      status: 200,
      body: {
        gatewayMode: this.state.gatewayMode,
        blockOnNoScale: this.state.blockOnNoScale,
        blockTareDuringShot: this.state.blockTareDuringShot,
        weightFlowMultiplier: this.state.weightFlowMultiplier,
        hotWaterFlowMultiplier: this.state.hotWaterFlowMultiplier,
        stopHotWaterAtWeight: this.state.stopHotWaterAtWeight,
        scalePowerMode: this.#scale.state.powerMode,
        ...this.others,
        chargingState: this.#chargingState,
      },
    }),
    "POST /api/v1/settings": ({ body }) => {
      const isShots = (name: string): name is keyof MockShots["state"] => name in this.state && name !== "shot";
      for (const [name, value] of Object.entries(body)) {
        if (value === undefined) continue;
        if (value === null) throw new Error(`The mock doesn't know what Decaid does without ${name}.`);
        if (name === "scalePowerMode") Object.assign(this.#scale.state, { powerMode: value });
        else if (isShots(name)) Object.assign(this.state, { [name]: value });
        else if (name in this.others) Object.assign(this.others, { [name]: value });
        else throw new Error(`The mock doesn't have the setting ${name} yet.`);
      }
      return { status: 200, body: undefined };
    },
  };
  readonly channels = {};
}
