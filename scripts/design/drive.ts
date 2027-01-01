import type { Locator, Page } from "@playwright/test";
import { grams, millis, type Grams } from "../../test/mock/server/units.ts";
import type { MockDecaid } from "../../test/mock/server/server.ts";
import type { Simulation } from "../../test/mock/simulate.ts";

/** Longer than anything takes, on the simulation's own clock. It's only here to stop a picture that would never be taken. */
const LONGEST_MS = 10 * 60_000;
const STEP_MS = 100;

/** Where the tablet thinks it is. Nothing real can have this address. */
export const TABLET = "192.0.2.1";
export const API = `${TABLET}:8080`;

type Name = string | RegExp;

/**
 * Uses Ritual as a person would, at a machine and a scale that are simulated. Time only passes when it's told to, so a picture
 * always comes out the same.
 */
export class Drive {
  readonly page: Page;
  /** What can be done at the machine and the scale, and what's in Decaid. */
  readonly decaid: Simulation;
  readonly #mock: MockDecaid;

  constructor(page: Page, mock: MockDecaid, decaid: Simulation) {
    this.page = page;
    this.decaid = decaid;
    this.#mock = mock;
  }

  // --- On the tablet

  button(name: Name): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }
  /** Taps buttons in order. Where there are several with one name, it's the first. */
  async press(...names: Name[]): Promise<void> {
    for (const name of names) await this.button(name).first().tap();
  }
  /** The same button, several times. */
  async repeat(name: Name, times: number): Promise<void> {
    for (let time = 0; time < times; time++) await this.press(name);
  }
  async type(label: string, text: string): Promise<void> {
    const field = this.page.getByLabel(label, { exact: true }).last();
    await field.fill(text);
    await field.blur();
  }
  async chooseDrink(name: string): Promise<void> {
    await this.press(/^Drink: /);
    await this.page
      .getByRole("dialog", { name: "Drink" })
      .getByRole("button", { name: new RegExp(`^${name}(?! is a favorite)`) })
      .first()
      .tap();
  }
  /** Opens Ritual again, with what Decaid has by now. */
  async reload(): Promise<void> {
    await this.page.reload();
  }

  // --- At the machine and the scale

  at(button: "espresso" | "steam" | "hotWater" | "flush"): void {
    this.decaid.machine.service.tapGroupHead(button);
  }
  /** What's on the scale altogether, and time for it to be still. */
  async put(weight: number, seconds = 2): Promise<void> {
    this.decaid.scale.service.state.load = grams(weight);
    await this.pass(seconds);
  }
  /** Presses what zeroes the scale, and waits for the scale to do it. Otherwise what's put on it next could be zeroed too. */
  async zero(name: Name): Promise<void> {
    const answer = this.page.waitForResponse(/scale\/tare$/);
    await this.press(name);
    await answer;
    await this.pass(1);
  }
  /** What's on the scale now, with the cup. */
  get load(): Grams {
    return this.decaid.scale.service.state.load;
  }

  // --- Time

  /** Moves the machine and the scale on until something is so. Ritual's own clock stands still meanwhile. */
  async until(isTrue: () => Promise<boolean> | boolean): Promise<void> {
    for (let passed = 0; passed < LONGEST_MS; passed += STEP_MS) {
      if (await isTrue()) return;
      this.#mock.advance(millis(STEP_MS));
      await this.#keepsUp();
    }
    throw new Error("What it waited for never came.");
  }
  /** Until this is on the screen. */
  untilText(text: Name): Promise<void> {
    return this.until(() => this.page.getByText(text, { exact: true }).first().isVisible());
  }
  /** Until the top bar begins with this. */
  untilStatus(text: string): Promise<void> {
    const bar = this.page.locator("header button[aria-expanded]");
    return this.until(async () => (await bar.allInnerTexts()).some((now) => now.startsWith(text)));
  }
  /** Moves everything on together. */
  async pass(seconds: number): Promise<void> {
    for (let second = 0; second < seconds; second++) await this.step(1_000);
  }
  /** The same by this many milliseconds. What moves by itself in the page doesn't follow, because a browser does that in real time. */
  async step(ms: number): Promise<void> {
    this.#mock.advance(millis(ms));
    await this.#keepsUp();
    await this.page.clock.runFor(ms);
  }
  /**
   * The page has what the machine and the scale just said. An answer takes the same way, and leaves after that. Without it, a busy
   * computer skips some of a shot, and its chart comes out a little different.
   */
  async #keepsUp(): Promise<void> {
    await this.page.evaluate(
      `fetch("http://${API}/api/v1/machine/state").then((answer) => answer.text()).then(() => undefined)`,
    );
  }
}
