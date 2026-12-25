import type { Service } from "../server/service.ts";
import type { MockShots } from "./shots.ts";

type R = "GET /api/v1/settings" | "POST /api/v1/settings";

/** Decaid's settings. Decaid has many more, but the gateway mode is the only one that Ritual uses. */
export class MockSettings implements Service<R, never> {
  /** The part of Decaid that the gateway mode is for, which has it. */
  readonly state: MockShots["state"];

  constructor(shots: MockShots) {
    this.state = shots.state;
  }

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/settings": () => ({ status: 200, body: { gatewayMode: this.state.gatewayMode } }),
    "POST /api/v1/settings": ({ body: { gatewayMode, ...others } }) => {
      const [other] = Object.keys(others);
      if (other !== undefined) throw new Error(`The mock doesn't have the setting ${other} yet.`);
      if (!gatewayMode) throw new Error("The mock doesn't know what Decaid does without a gateway mode.");
      this.state.gatewayMode = gatewayMode;
      return { status: 200, body: undefined };
    },
  };
  readonly channels = {};
}
