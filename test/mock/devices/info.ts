import type { Service } from "../server/service.ts";

type R = "GET /api/v1/info";

/** What Decaid says about itself. */
export class MockInfo implements Service<R, never> {
  readonly state = { version: "0.9.5", localIp: "192.168.1.24" };

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/info": () => ({
      status: 200,
      body: {
        commit: "0000000000000000000000000000000000000000",
        commitShort: "0000000",
        branch: "main",
        buildTime: "2026-01-01T00:00:00Z",
        buildNumber: "1",
        appStore: false,
        fullVersion: `${this.state.version}+1`,
        ...this.state,
      },
    }),
  };
  readonly channels = {};
}
