import type { Page } from "@playwright/test";

const STEP_MS = 100;
/** Longer than anything in the prototype takes, on the prototype's own clock. */
const LONGEST_MS = 10 * 60_000;

/** Uses the prototype as a person would, on a clock that only moves when it's told to, so pictures always come out the same. */
export class Drive {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Presses buttons in order. Each is named by its `data-a`, which also covers the ones that pretend to be the machine. */
  async tap(...actions: string[]): Promise<void> {
    for (const action of actions) {
      const button = this.page.locator(`[data-a="${action}"]`).first();
      if ((await button.count()) === 0) throw new Error(`There's no button for "${action}" here.`);
      if (await button.isDisabled()) throw new Error(`The button for "${action}" is disabled.`);
      await button.dispatchEvent("click");
    }
  }

  async run(ms: number): Promise<void> {
    await this.page.clock.runFor(ms);
  }

  /** Lets time pass until something is on the screen. */
  async until(selector: string): Promise<void> {
    const wanted = this.page.locator("#stage").locator(selector).first();
    for (let passed = 0; passed < LONGEST_MS; passed += STEP_MS) {
      if ((await wanted.count()) > 0) return;
      await this.run(STEP_MS);
    }
    throw new Error(`"${selector}" never came up.`);
  }
}
