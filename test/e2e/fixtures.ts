import { test as base, expect, type Page } from "@playwright/test";
import type { MachineOptions } from "../mock/devices/machine.ts";
import type { GatewayMode } from "../mock/devices/shots.ts";
import { play, type ScenarioName } from "../mock/scenarios.ts";
import { MockDecaid } from "../mock/server/server.ts";
import { millis } from "../mock/server/units.ts";
import { API_HOST, SKIN_HOST, SKIN_ORIGIN, SKIN_URL } from "./addresses.ts";
import { startNetwork } from "./network.ts";
import { helpPlaywright } from "./old-browser-help.ts";

interface Options extends MachineOptions {
  readonly gatewayMode?: GatewayMode;
}

/** Ritual on a tablet, with a mock Decaid of its own. Time only passes in `reach`. */
export class Tablet {
  readonly #page: Page;
  readonly #mock: MockDecaid;
  readonly #isOld: boolean;

  constructor(page: Page, mock: MockDecaid, isOld: boolean) {
    this.#page = page;
    this.#mock = mock;
    this.#isOld = isOld;
  }

  /** Opens Ritual, with a machine and a scale that do what the scenario says. */
  async open(scenario: ScenarioName, { gatewayMode = "tracking", ...options }: Options = {}) {
    const decaid = play(this.#mock, scenario, options);
    // As first-time setup leaves it.
    Object.assign(decaid.settings.service.state, { gatewayMode, blockOnNoScale: true });
    await this.show();
    return decaid;
  }

  /** Opens Ritual, with whatever the mock has already. */
  async show(): Promise<void> {
    // Otherwise Ritual could take the machine for gone when this computer is slow.
    await this.#page.clock.install({ time: 0 });
    await this.#page.clock.pauseAt(1_000);
    await this.#page.goto("/");
    if (this.#isOld) await helpPlaywright(this.#page);
  }

  /** Restarts Ritual, as closing and opening it would. */
  async reload(): Promise<void> {
    await this.#page.reload();
    if (this.#isOld) await helpPlaywright(this.#page);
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

/** What a project says about its tablet. */
export interface TabletOptions {
  /** Whether its browser is as old as the oldest that Ritual runs in. */
  readonly isOld: boolean;
}

interface Fixtures extends TabletOptions {
  readonly mock: MockDecaid;
  readonly tablet: Tablet;
}

export const test = base.extend<Fixtures>({
  isOld: [false, { option: true }],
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
  tablet: async ({ page, mock, isOld }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await use(new Tablet(page, mock, isOld));
    expect(errors).toEqual([]);
  },
});
export { expect };
