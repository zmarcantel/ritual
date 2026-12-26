import { test as base, expect, type Page } from "@playwright/test";
import type { MachineOptions } from "../mock/devices/machine.ts";
import type { GatewayMode } from "../mock/devices/shots.ts";
import { play, type ScenarioName } from "../mock/scenarios.ts";
import { MockDecaid } from "../mock/server/server.ts";
import { millis } from "../mock/server/units.ts";
import { API_HOST, SKIN_HOST, SKIN_ORIGIN, SKIN_URL } from "./addresses.ts";
import { startNetwork } from "./network.ts";

interface Options extends MachineOptions {
  readonly gatewayMode?: GatewayMode;
}

/** Ritual on a tablet, with a mock Decaid of its own. Time only passes in `reach`. */
export class Tablet {
  readonly #page: Page;
  readonly #mock: MockDecaid;

  constructor(page: Page, mock: MockDecaid) {
    this.#page = page;
    this.#mock = mock;
  }

  /** Opens Ritual, with a machine and a scale that do what the scenario says. */
  async open(scenario: ScenarioName, { gatewayMode = "tracking", ...options }: Options = {}) {
    const decaid = play(this.#mock, scenario, options);
    decaid.settings.service.state.gatewayMode = gatewayMode;
    // Otherwise Ritual could take the machine for gone when this computer is slow.
    await this.#page.clock.install({ time: 0 });
    await this.#page.clock.pauseAt(1_000);
    await this.#page.goto("/");
    return decaid;
  }

  /** Moves the simulation on until something is true. */
  async reach(isTrue: () => Promise<boolean>): Promise<void> {
    while (!(await isTrue())) this.#mock.advance(millis(100));
  }

  /** Moves the simulation on until the machine is doing this. */
  reachStatus(text: string): Promise<void> {
    // A locator's `innerText` would wait for there to be a status, and the simulation would never get there.
    return this.reach(async () => (await this.#page.getByRole("status").allInnerTexts()).includes(text));
  }

  /** Moves the simulation on until this is on screen. */
  reachText(text: string): Promise<void> {
    return this.reach(() => this.#page.getByText(text, { exact: true }).isVisible());
  }

  /** What's on the scale, as Ritual shows it. NaN without one. */
  async weight(): Promise<number> {
    const [weight] = await this.#page.getByLabel("Scale").getByRole("definition").allInnerTexts();
    return Number.parseFloat(weight ?? "");
  }

  press(name: string): Promise<void> {
    return this.#page.getByRole("button", { name, exact: true }).tap();
  }
}

interface Fixtures {
  readonly mock: MockDecaid;
  readonly tablet: Tablet;
}

export const test = base.extend<Fixtures>({
  // Playwright insists on the braces, even with nothing in them.
  // oxlint-disable-next-line eslint/no-empty-pattern
  mock: async ({}, use) => {
    const mock = await MockDecaid.start({ skinOrigin: SKIN_ORIGIN });
    await use(mock);
    await mock.close();
  },
  proxy: async ({ mock }, use) => {
    const network = await startNetwork(
      new Map([
        [SKIN_HOST, new URL(SKIN_URL).host],
        [API_HOST, mock.host],
      ]),
    );
    await use({ server: network.url });
    await network.close();
  },
  tablet: async ({ page, mock }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await use(new Tablet(page, mock));
    expect(errors).toEqual([]);
  },
});
export { expect };
