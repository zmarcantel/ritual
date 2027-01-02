import { test as base, expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import type { MachineOptions } from "../mock/devices/machine.ts";
import type { GatewayMode } from "../mock/devices/shots.ts";
import { play, type ScenarioName } from "../mock/scenarios.ts";
import { MockDecaid } from "../mock/server/server.ts";
import { millis } from "../mock/server/units.ts";
import type { Simulation } from "../mock/simulate.ts";
import { API_HOST, SKIN_HOST, SKIN_ORIGIN, SKIN_URL } from "./addresses.ts";
import { WELCOMED_KEY } from "../../src/screens/welcomed.ts";
import { startNetwork } from "./network.ts";
import { helpPlaywright } from "./old-browser-help.ts";
import { protectWindowServer } from "./window-server.ts";

interface Options extends MachineOptions {
  readonly gatewayMode?: GatewayMode;
  /** Whether nobody has been through first-time setup yet. */
  readonly isNew?: boolean;
  /** Whether there's one from the start. */
  readonly hasScale?: boolean;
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
  async open(
    scenario: ScenarioName,
    { gatewayMode = "tracking", isNew = false, hasScale = true, ...options }: Options = {},
  ) {
    const decaid = play(this.#mock, scenario, options);
    decaid.scale.service.state.connected = hasScale;
    // As first-time setup leaves it.
    Object.assign(decaid.settings.service.state, { gatewayMode, blockOnNoScale: !isNew });
    await this.show({ isNew });
    return decaid;
  }

  /** Opens Ritual, with whatever the mock has already. */
  async show({ isNew = false } = {}): Promise<void> {
    if (!isNew) await this.#page.addInitScript((key) => localStorage.setItem(key, "yes"), WELCOMED_KEY);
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
    while (!(await isTrue())) {
      this.#mock.advance(millis(100));
      await this.#letItArrive();
    }
  }

  /** Moves the simulation on until the top bar says that this is happening. */
  reachStatus(text: string): Promise<void> {
    // A locator's `innerText` would wait for there to be a bar, and the simulation would never get there.
    return this.reach(async () => (await this.#bar.allInnerTexts()).some((bar) => bar.startsWith(text)));
  }

  get #bar() {
    return this.#page.locator("header button[aria-expanded]");
  }

  /** Moves the simulation on until this is on screen. */
  reachText(text: string): Promise<void> {
    // A band has its words more than once, in one color for each part of it.
    return this.reach(() => this.#page.getByText(text, { exact: true }).first().isVisible());
  }

  /** From a shot that still runs to its milk, with the cup left where it is. */
  async goOnToMilk(): Promise<void> {
    await this.reachText("Next: Milk");
    await this.press("Next: Milk");
  }

  /** Steams until the time is up, purges the wand, and pours the milk into the cup. */
  async steamMilk({ machine }: Pick<Simulation, "machine">): Promise<void> {
    machine.service.tapGroupHead("steam");
    await this.reachStatus("Tap Stop to purge");
    machine.service.tapGroupHead("steam");
    await this.reachText("Finish");
    await this.press("Finish");
    await this.reachText("Next drink");
  }

  /** Moves Ritual's own clock on until the mock has heard something that it only says a moment later. */
  async reachMock(hasHeard: () => boolean): Promise<void> {
    while (!hasHeard()) await this.#page.clock.runFor(100);
  }

  /** Presses Stop, and waits for the mock to hear it. The simulation would run on meanwhile, and a shot could be over by then. */
  async stop(): Promise<void> {
    const answer = this.#page.waitForResponse(/machine\/state\/idle$/);
    // After steam that ran out, it says what it's for.
    await this.#page.getByRole("button", { name: /^Stop( to purge)?$/ }).tap();
    await answer;
  }

  /** Moves the simulation and Ritual's own clock on together, for what takes minutes. */
  async pass(seconds: number): Promise<void> {
    for (let second = 0; second < seconds; second++) {
      this.#mock.advance(millis(1_000));
      await this.#letItArrive();
      await this.#page.clock.runFor(1_000);
    }
  }

  /**
   * Lets Ritual hear what the mock said, on a computer that's busy too. Otherwise its clock could be seconds further before it
   * knows what's on the scale, and nothing would move it on again. The machine's and the scale's messages also come over
   * connections of their own, so one could be far behind, and Ritual would take the scale for gone.
   */
  async #letItArrive(): Promise<void> {
    await this.#mock.heard();
    // The browser has it now. The page has a turn before it answers this.
    await this.#page.evaluate(() => undefined);
  }

  /** What's on the scale, as the top bar shows it, or the page if that has it larger. NaN without one. */
  async weight(): Promise<number> {
    const [bar] = await this.#bar.allInnerTexts();
    const inBar = /Scale\s+([−\d.]+)g/.exec(bar ?? "")?.[1];
    const [large] = await this.#page
      .getByRole("main")
      .getByText(/^−?\d+\.\dg$/)
      .allInnerTexts();
    return Number.parseFloat((inBar ?? large ?? "").replace("−", "-"));
  }

  /** As the settings do, but without leaving the page. */
  async look(theme: "dark" | "light"): Promise<void> {
    await this.#page.evaluate((now) => (document.documentElement.dataset.theme = now), theme);
  }

  press(name: string): Promise<void> {
    return this.#page.getByRole("button", { name, exact: true }).tap();
  }

  /** A value that has a panel of its own, such as "Dose", with one of the buttons in there. Then it closes the panel. */
  async change(value: string, button: string, times = 1): Promise<void> {
    const opener = this.#page.getByRole("button", { name: new RegExp(`^${value}: .*Change$`) });
    await opener.tap();
    for (let time = 0; time < times; time++) await this.press(button);
    await opener.tap();
    await expect(this.#page.getByRole("dialog", { name: value })).toHaveCount(0);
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
  /** Before every test, also one that doesn't ask for it. */
  readonly protection: void;
}

export const test = base.extend<Fixtures>({
  protection: [
    async ({ browserName }, use) => {
      if (browserName === "webkit") await protectWindowServer();
      await use();
    },
    { auto: true },
  ],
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

/** To look at, in the report. */
export const attach = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path });
};

/** What's cut off, or covers something else, on the page that's shown. */
export const cutOff = (page: Page) =>
  page.evaluate(() => {
    const content = document.querySelector("main > div")!;
    // What's in the middle of a page can also run into what's above and below it, without making the page any taller.
    return [content, ...content.querySelectorAll("[data-middle]")]
      .filter((part) => part.scrollHeight > part.clientHeight + 1 || part.scrollWidth > part.clientWidth + 1)
      .map((part) => `${part.scrollWidth}x${part.scrollHeight} in ${part.clientWidth}x${part.clientHeight}`);
  });

/** From the menu on Setup, which the summary leads to. */
export async function chooseDrink(page: Page, drink: string): Promise<void> {
  const next = page.getByRole("button", { name: "Next drink" });
  if (await next.isVisible()) await next.tap();
  await page.getByRole("button", { name: /^Drink: / }).tap();
  const menu = page.getByRole("dialog", { name: "Drink" });
  // A favorite is there twice, and does the same in both places.
  await menu
    .getByRole("button", { name: new RegExp(`^${drink}(?! is a favorite)`) })
    .first()
    .tap();
  await expect(menu).toHaveCount(0);
}

/**
 * Whether all of what's typed is visible. A browser only tells both widths in whole pixels, and an old one doesn't round them the same
 * way, so the field is compared with itself when it's empty.
 */
export const isAllVisible = (field: Locator) =>
  field.evaluate((it: HTMLInputElement) => {
    const { value, scrollWidth } = it;
    it.value = "";
    const empty = it.scrollWidth;
    it.value = value;
    return scrollWidth === empty;
  });
