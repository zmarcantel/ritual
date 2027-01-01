// Makes a flat white with the built skin, and photographs its screen for every picture of the film.

import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import type { Browser, Locator } from "@playwright/test";
import { grams, millis } from "../../test/mock/server/units.ts";
import type { Simulation } from "../../test/mock/simulate.ts";
import type { Drive } from "../design/drive.ts";
import { NOW, openTablet } from "../design/tablet.ts";
import { FRIEND_BLEND, GOOD_VIBES } from "./coffees.ts";
import { AMOUNTS, FPS, type Finger, type Frame, type Scene } from "./story.ts";

/** The camera comes close to it, so it's sharper than the page needs. */
const SHARPNESS = 1.5;
const FRAME_MS = 1_000 / FPS;
/** What takes half a minute in a kitchen goes by this many times as fast. */
const FAST = 8;
/** So that a mistake doesn't film forever. */
const LONGEST = 500;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

/** Both coffees, each with settings of its own, and the first one chosen. */
function begin({ coffees, scale, store, workflow }: Simulation): void {
  const add = (roaster: string, name: string, country: string, weightRemaining: number, look: unknown) => {
    const bean = coffees.service.add(
      { roaster, name, country },
      { weight: 300, weightRemaining, roastDate: daysAgo(10) },
    );
    bean.extras = { ritual: { version: 1, look } };
    return bean.id;
  };
  const usual = add("Greater Goods", "Good Vibes", "Brazil", 162, GOOD_VIBES);
  const other = add("Creature Coffee", "Friend Blend", "Guatemala", 274, FRIEND_BLEND);
  store.service.state.kept.ritual = {
    preferences: { bagPictures: true },
    shelf: {
      chosen: usual,
      usual,
      recipes: {
        [usual]: { dose: 18, targetYield: 36, temperature: 90 },
        [other]: { dose: AMOUNTS.beans, targetYield: AMOUNTS.shot, temperature: 94 },
      },
      grinds: { [usual]: { without: "2.4" }, [other]: { without: "1.9" } },
    },
  };
  Object.assign(workflow.service.state.current.context, {
    coffeeName: "Good Vibes",
    coffeeRoaster: "Greater Goods",
    targetDoseWeight: 18,
    targetYield: 36,
    grinderSetting: "2.4",
  });
  scale.service.state.reportsEvery = millis(100);
}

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

const eased = (part: number) => part * part * (3 - 2 * part);

/** Goes on one picture at a time. */
class Recorder {
  readonly frames: Frame[] = [];
  readonly #drive: Drive;
  readonly #folder: string;
  #finger: Finger | undefined;

  constructor(drive: Drive, folder: string) {
    this.#drive = drive;
    this.#folder = folder;
  }

  async pass(ms: number): Promise<void> {
    await this.#drive.step(ms);
    await this.#drive.page.evaluate(moveAnimations(ms));
  }

  async frame(scene: Scene, speed = 1): Promise<void> {
    for (let step = 0; step < speed; step++) await this.pass(FRAME_MS);
    const file = join(this.#folder, pictureName(this.frames.length));
    await writeFile(file, await this.#drive.page.screenshot({ type: "jpeg", quality: 92 }));
    this.frames.push({ scene, weight: this.#scale.weight, finger: this.#finger });
  }

  async film(scene: Scene, seconds: number): Promise<void> {
    for (let frame = 0; frame < seconds * FPS; frame++) await this.frame(scene);
  }

  /** What's on the scale changes in a part of the scene, from `start` to `end`, both from 0 to 1. */
  async weigh(scene: Scene, seconds: number, to: number, start = 0, end = 1): Promise<void> {
    const from = this.#scale.state.load;
    const count = Math.round(seconds * FPS);
    for (let frame = 1; frame <= count; frame++) {
      const part = Math.min(1, Math.max(0, (frame / count - start) / (end - start)));
      this.#scale.state.load = grams(from + (to - from) * eased(part));
      await this.frame(scene);
    }
  }

  async filmUntil(scene: Scene, words: string, speed: number): Promise<void> {
    const found = this.#drive.page.getByText(words, { exact: true }).first();
    for (let count = 0; !(await found.isVisible()); count++) {
      if (count === LONGEST) throw new Error(`It never said "${words}".`);
      await this.frame(scene, speed);
    }
  }

  async tap(scene: Scene, button: Locator): Promise<void> {
    const box = await button.boundingBox();
    if (!box) throw new Error(`There's nothing to tap for "${scene}".`);
    const at = { x: box.x + Math.min(box.width / 2, 200), y: box.y + box.height / 2 };
    const COMES = 11;
    const GOES = 7;
    for (let frame = 1; frame <= COMES; frame++) {
      this.#finger = { ...at, there: frame / COMES, isDown: frame > COMES - 3 };
      await this.frame(scene);
    }
    await button.tap();
    for (let frame = 1; frame <= GOES; frame++) {
      this.#finger = { ...at, there: 1 - frame / GOES, isDown: false };
      await this.frame(scene);
    }
    this.#finger = undefined;
  }

  get #scale() {
    return this.#drive.decaid.scale.service;
  }
}

export const pictureName = (index: number) => `${String(index).padStart(4, "0")}.jpg`;

/** `skin` is where the built skin is served, and `folder` gets the pictures. */
export async function record(browser: Browser, skin: string, folder: string): Promise<readonly Frame[]> {
  const tablet = await openTablet(browser, skin, { begin, sharpness: SHARPNESS, moves: true });
  try {
    const { drive } = tablet;
    const recorder = new Recorder(drive, folder);
    await makeFlatWhite(drive, recorder);
    tablet.check();
    return recorder.frames;
  } finally {
    await tablet.close();
  }
}

async function makeFlatWhite(d: Drive, r: Recorder): Promise<void> {
  const { service: scale } = d.decaid.scale;
  const { bowl, beans, cup, pitcher, milk } = AMOUNTS;
  const first = (name: string | RegExp) => d.button(name).first();

  // The bowl is on the scale already, and zeroed.
  for (let count = 0; count < 60; count++) await r.pass(100);
  scale.state.load = grams(bowl);
  scale.tare();
  for (let count = 0; count < 20; count++) await r.pass(100);

  await r.film("hello", 1.4);
  await r.tap("openDrinks", first(/^Drink: /));
  await r.film("seeDrinks", 0.7);
  await r.tap("pickDrink", first(/^Flat White(?! is a favorite)/));
  await r.film("drinkPicked", 1.9);
  await r.tap("openCoffees", first(/^Coffee: /));
  await r.film("seeCoffees", 1.1);
  await r.tap("pickCoffee", first(/^Friend Blend/));
  await r.film("coffeePicked", 2.6);

  await r.film("bagComes", 0.9);
  await r.weigh("beansFall", 3.2, bowl + beans);
  await r.film("beansWeighed", 1.5);
  await r.tap("next", first("Next: Brew"));
  await r.weigh("bowlGoes", 1, 0, 0, 0.4);
  await r.film("scaleToTray", 1.1);
  await r.weigh("cupOnScale", 1.4, cup, 0.6);
  await r.film("ready", 0.8);
  d.at("espresso");
  await r.filmUntil("brew", "Next: Milk", FAST);
  await r.film("brewed", 1.5);

  await r.weigh("liftCup", 1, 0, 0, 0.5);
  await r.film("cupGone", 1.8);
  await r.film("scaleBack", 1.3);
  await r.tap("zero", first("Zero"));
  await r.film("zeroed", 0.5);
  await r.weigh("pitcherOnScale", 1.7, pitcher, 0.55);
  await r.film("asks", 1.6);
  await r.tap("zeroPitcher", first("Yes, zero it"));
  await r.film("bottleComes", 1);
  await r.weigh("pour", 3.4, pitcher + milk);
  await r.film("poured", 1.4);
  await r.weigh("liftPitcher", 1, 0, 0, 0.5);
  await r.film("pitcherLifted", 2);
  d.at("steam");
  await r.filmUntil("steam", "On time", FAST);
  await r.film("steam", 0.4);
  d.at("steam");
  await r.filmUntil("purge", "Pour the milk into the cup", FAST);
  await r.film("drink", 3.4);
}
