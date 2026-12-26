import type { Grinder } from "../../../.decaid/rest.ts";
import type { GrinderSnapshot, GrinderSnapshotState } from "../../../.decaid/websocket-schemas.ts";
import type { VirtualClock } from "../server/clock.ts";
import type { Service } from "../server/service.ts";

type R = "GET /api/v1/grinders";
type C = "ws/v1/grinder/snapshot";

/** A grinder that's connected. In Decaid that takes a plugin. */
export interface ConnectedGrinder {
  readonly id: string;
  readonly name: string;
  state: GrinderSnapshotState;
}

/** Grinders: the one that's connected, if any, and the records that Decaid keeps. */
export class MockGrinder implements Service<R, C> {
  readonly state = { connected: undefined as ConnectedGrinder | undefined, records: new Map<string, Grinder>() };
  #reported: string | undefined;
  readonly #clock: VirtualClock;

  constructor(clock: VirtualClock) {
    this.#clock = clock;
  }

  connect(id: string): ConnectedGrinder {
    return (this.state.connected = { id, name: "Mock Grinder", state: "idle" });
  }

  /** Adds a record, as someone does in Decaid's settings or in a skin. */
  addRecord(id: string, model: string): void {
    const { timestamp } = this.#clock;
    const times = { createdAt: timestamp, updatedAt: timestamp };
    this.state.records.set(id, { id, model, archived: false, settingType: "numeric", ...times });
  }

  readonly routes: Service<R, C>["routes"] = {
    "GET /api/v1/grinders": ({ query }) => ({
      status: 200,
      body: [...this.state.records.values()].filter(({ archived }) => !archived || query?.includeArchived),
    }),
  };

  // Without a grinder, it stays open, and silent.
  readonly channels: Service<R, C>["channels"] = { "ws/v1/grinder/snapshot": { greet: () => this.#snapshot } };

  emit: Service<R, C>["emit"] = (_, publish) => {
    const { connected } = this.state;
    const now = connected && `${connected.id} ${connected.state}`;
    if (this.#snapshot && now !== this.#reported) publish("ws/v1/grinder/snapshot", this.#snapshot);
    this.#reported = now;
  };

  get #snapshot(): GrinderSnapshot | undefined {
    const { connected } = this.state;
    return connected && { timestamp: this.#clock.timestamp, state: connected.state };
  }
}
