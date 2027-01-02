// Uses Ritual one picture of the film at a time.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { grams } from "../../test/mock/server/units.ts";
import type { Drive } from "../design/drive.ts";
import { FPS, pictureOf, type Box, type Frame, type OnScreen } from "./story.ts";

const FRAME_MS = 1_000 / FPS;
/** So that a mistake doesn't film forever. */
const LONGEST = 500;

/**
 * The browser runs CSS transitions and animations in real time, whatever the page's clock says. So each is stopped, and moved on by as
 * much as the film does.
 */
const moveAnimations = (ms: number) => `{
  const reached = (globalThis.reached ??= new WeakMap());
  for (const animation of document.getAnimations()) {
    if (animation.playState === "finished") continue;
    const time = (reached.get(animation) ?? 0) + ${ms};
    reached.set(animation, time);
    animation.pause();
    if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
    else animation.currentTime = time;
  }
}`;

const within = (part: number) => Math.min(1, Math.max(0, part));
const eased = (part: number) => part * part * (3 - 2 * part);

/** Goes on one picture at a time. */
export class Recorder<S extends string> {
  readonly frames: Frame<S>[] = [];
  readonly #drive: Drive;
  readonly #folder: string;
  /** Filmed too, while there is one. */
  phone: Page | undefined;
  #tablet: OnScreen = {};
  #onPhone: OnScreen = {};

  constructor(drive: Drive, folder: string) {
    this.#drive = drive;
    this.#folder = folder;
  }

  async pass(ms: number): Promise<void> {
    await this.#drive.step(ms);
    await this.#drive.page.evaluate(moveAnimations(ms));
    await this.phone?.clock.runFor(ms);
    await this.phone?.evaluate(moveAnimations(ms));
  }

  async frame(scene: S, speed = 1): Promise<void> {
    for (let step = 0; step < speed; step++) await this.pass(FRAME_MS);
    await this.#photograph("tablet", this.#drive.page);
    if (this.phone) await this.#photograph("phone", this.phone);
    this.frames.push({
      scene,
      weight: this.#scale.weight,
      tablet: this.#tablet,
      ...(this.phone && { phone: this.#onPhone }),
    });
  }
  async #photograph(screen: "tablet" | "phone", page: Page): Promise<void> {
    const file = join(this.#folder, pictureOf(screen, this.frames.length));
    await writeFile(file, await page.screenshot({ type: "jpeg", quality: 92 }));
  }
  #put(page: Page, what: OnScreen): void {
    if (page === this.phone) this.#onPhone = what;
    else this.#tablet = what;
  }

  /** With a mark around a part of the tablet's screen, if the caption is about that. `move` is for what changes in every picture. */
  async film(scene: S, seconds: number, mark?: Box, move?: (part: number) => Promise<void>): Promise<void> {
    const count = Math.ceil(seconds * FPS);
    for (let frame = 0; frame < count; frame++) {
      const part = frame / count;
      const there = eased(within((part - 0.08) / 0.14)) * (1 - eased(within((part - 0.9) / 0.1)));
      if (mark) this.#tablet = { mark: { ...mark, there } };
      await move?.(part);
      await this.frame(scene);
    }
    if (mark) this.#tablet = {};
  }

  /** What's on the scale changes in a part of the scene, from `start` to `end`, both from 0 to 1. */
  async weigh(scene: S, seconds: number, to: number, start = 0, end = 1): Promise<void> {
    const from = this.#scale.state.load;
    const count = Math.round(seconds * FPS);
    for (let frame = 1; frame <= count; frame++) {
      const part = within((frame / count - start) / (end - start));
      this.#scale.state.load = grams(from + (to - from) * eased(part));
      await this.frame(scene);
    }
  }

  async filmUntil(scene: S, words: string, speed: number): Promise<void> {
    const found = this.#drive.page.getByText(words, { exact: true }).first();
    for (let count = 0; !(await found.isVisible()); count++) {
      if (count === LONGEST) throw new Error(`It never said "${words}".`);
      await this.frame(scene, speed);
    }
  }

  /** On the tablet or the phone. `act` is what it does, if that isn't a tap. */
  async tap(scene: S, button: Locator, act: () => Promise<void> = () => button.tap()): Promise<void> {
    const box = await button.boundingBox();
    if (!box) throw new Error(`There's nothing to tap for "${scene}".`);
    await this.touch(scene, button.page(), { x: box.x + Math.min(box.width / 2, 200), y: box.y + box.height / 2 }, act);
  }

  async touch(scene: S, page: Page, at: { x: number; y: number }, act: () => Promise<void>): Promise<void> {
    const COMES = 11;
    const GOES = 7;
    for (let frame = 1; frame <= COMES; frame++) {
      this.#put(page, { finger: { ...at, there: frame / COMES, isDown: frame > COMES - 3 } });
      await this.frame(scene);
    }
    await act();
    for (let frame = 1; frame <= GOES; frame++) {
      this.#put(page, { finger: { ...at, there: 1 - frame / GOES, isDown: false } });
      await this.frame(scene);
    }
    this.#put(page, {});
  }

  get #scale() {
    return this.#drive.decaid.scale.service;
  }
}
