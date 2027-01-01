// What moves while a flat white is made.

import * as THREE from "three";
import { AMOUNTS, FLAT_WHITE, FLAT_WHITE_CHAPTERS, type Scene } from "../flat-white.ts";
import type { Frame } from "../story.ts";
import { bag, BAG_MOUTH, Beans, tipped } from "./beans.ts";
import { bottle, BOTTLE_MOUTH } from "./bottle.ts";
import { Cup } from "./cup.ts";
import { CLOSE, Kitchen, mixedShot, WHOLE, type Props, type Shot } from "./kitchen.ts";
import { Steam, Stream } from "./liquids.ts";
import { GROUP, TRAY, WAND } from "./machine.ts";
import { LIP, Pitcher } from "./pitcher.ts";
import { Scale, SCALE_TOP } from "./scale.ts";
import { vector, type At } from "./shapes.ts";
import { between, gentle, hop, type Timing } from "./timing.ts";

const CUP: Shot = { from: [-6, 58, 88], at: [-13.3, 7.6, 18.5], view: 18.5 };

/** Where the scale is when it isn't under the group, and where the cup waits. */
const BESIDE = { x: 15, z: 5.5 };
const CUP_AT = { x: -19.3, z: 22 };
/** Outside the picture, to the right. */
const AWAY = 44;

const turnedBy = (point: At, angle: number) => vector(...point).applyAxisAngle(vector(0, 0, 1), angle);

export class FlatWhite extends Kitchen<Scene> {
  readonly #last: Shot;
  readonly #scale = new Scale(this.scene);
  readonly #cup = new Cup(this.scene);
  readonly #pitcher = new Pitcher(this.scene);
  readonly #beans = new Beans(this.scene);
  readonly #bag = bag(this.scene);
  readonly #bottle = bottle(this.scene);
  readonly #coffee = new Stream(this.scene, "#5a2c16", 0.2);
  readonly #milk = new Stream(this.scene, "#f6ecd9", 0.28);
  readonly #steam = new Steam(this.scene);

  /** `last` is how it ends. */
  constructor(props: Props<Scene>, last = CUP) {
    super("flat-white", FLAT_WHITE, FLAT_WHITE_CHAPTERS, props);
    this.#last = last;
  }

  protected act(time: number, frame: Frame<Scene>): Shot {
    this.#scale.say(frame.weight);
    this.#moveScale(time);
    this.#moveBeans(time);
    this.#moveCup(time, frame);
    this.#movePitcher(time, frame);
    return this.#shotAt(time);
  }

  /** Close to the screen when it's about that, and at the end close to the cup. */
  #shotAt(time: number): Shot {
    const done = (
      ...of: Parameters<Timing<Scene>["done"]> extends [infer S, number, ...infer R] ? [S, ...R] : never
    ) => {
      const [scene, from, to] = of;
      return this.timing.done(scene, time, from, to);
    };
    const near =
      1 -
      done("bagComes", -0.6, 0.9) +
      done("cupGone", 0.05, 0.5) -
      done("scaleBack", -0.1, 0.5) +
      done("asks", -0.1, 0.35) -
      done("bottleComes", 0.2, 1) +
      0.8 * (done("pitcherLifted", 0.3, 0.65) - done("steam", 0.02, 0.16));
    const last = done("drink", 0.1, 0.55);
    const part = Math.min(1, Math.max(0, near));
    return mixedShot(mixedShot(WHOLE, CLOSE, part), this.#last, last);
  }

  /** Beside the machine, then under the cup, and back. */
  #moveScale(time: number): void {
    const there = this.timing.done("scaleToTray", time, 0, 0.95);
    const back = this.timing.done("scaleBack", time, 0.05, 0.95);
    const part = there - back;
    const up = hop(back > 0 ? back : there);
    this.#scale.group.position.set(
      between(BESIDE.x, GROUP.x, part),
      between(0, TRAY, gentle(part * 1.6)) + 2.5 * up,
      between(BESIDE.z, GROUP.z, part) + 9 * up,
    );
  }

  #moveBeans(time: number): void {
    const timing = this.timing;
    const { bowl } = this.#beans;
    const goes = timing.done("bowlGoes", time);
    bowl.visible = goes < 1;
    bowl.position.set(between(BESIDE.x, AWAY, goes), SCALE_TOP + 9 * hop(Math.min(1, goes * 1.2) / 2), BESIDE.z);

    const comes = timing.done("bagComes", time);
    const leaves = timing.done("beansWeighed", time, 0, 0.6);
    const TIPPED = 1.98;
    const pours = vector(BESIDE.x + 0.4, 15.5, BESIDE.z);
    this.#bag.visible = comes > 0 && leaves < 1;
    this.#bag.rotation.z = TIPPED * tipped(comes, leaves);
    this.#bag.position
      .copy(pours)
      .sub(turnedBy([0, BAG_MOUTH, 0], TIPPED))
      .add(vector(16 * (1 - comes) + 24 * leaves, 2 * (1 - comes) + 3 * leaves, 0));
    this.#beans.fall(pours, timing.part("beansFall", time));
  }

  #moveCup(time: number, { scene, weight }: Frame<Scene>): void {
    const timing = this.timing;
    const waits = vector(CUP_AT.x, 0, CUP_AT.z);
    const stands = vector(GROUP.x, TRAY + SCALE_TOP, GROUP.z);
    const comes = timing.done("cupOnScale", time, 0, 0.66);
    const lifted = timing.done("liftCup", time);
    const goes = timing.done("cupGone", time, 0, 0.5);
    const { position } = this.#cup.group;
    if (goes > 0) {
      position.lerpVectors(stands, waits, goes);
      position.y = between(stands.y + 2.4, 0, gentle((goes - 0.25) / 0.75)) + 2 * hop(goes);
      position.z += 7 * hop(goes);
    } else {
      position.lerpVectors(waits, stands, comes);
      position.y = between(0, stands.y, gentle(comes * 1.25)) + 3 * hop(comes) + 2.4 * lifted;
      position.z += 6 * hop(comes);
    }

    const shot =
      scene === "brew" ? Math.min(1, Math.max(0, weight / AMOUNTS.shot)) : timing.isPast("brew", time) ? 1 : 0;
    const milk = timing.done("drink", time, 0.42, 0.9);
    const height = 0.97 + 1.6 * shot + 3.35 * milk;
    this.#cup.fill(height, milk, gentle((milk - 0.45) / 0.55));
    if (scene === "brew" && weight > 0.1 && timing.part("brew", time) < 0.97)
      this.#coffee.run(vector(GROUP.x, GROUP.y, GROUP.z), position.y + height);
    else this.#coffee.stop();

    // From the pitcher, which is tipped by now.
    const tilt = this.#tilt(time);
    if (milk > 0.01 && milk < 0.985)
      this.#milk.run(this.#pitcherAt(time).add(turnedBy(LIP, tilt)), position.y + height);
    else this.#milk.stop();
  }

  #tilt(time: number): number {
    const timing = this.timing;
    return TILT * timing.done("drink", time, 0.3, 0.48) * (1 - 0.75 * timing.done("drink", time, 0.9, 1));
  }

  /** On the scale, in the hand, at the wand, and over the cup. */
  #pitcherAt(time: number): THREE.Vector3 {
    const timing = this.timing;
    const comes = timing.done("pitcherOnScale", time, 0, 0.62);
    const lifted = timing.done("liftPitcher", time);
    const steams = timing.done("pitcherLifted", time, 0, 0.5);
    const pours = timing.done("drink", time, 0, 0.36);
    const leaves = timing.done("drink", time, 0.9, 1);
    const wand = vector(WAND.x, WAND.y + 2.6, WAND.z);
    if (pours > 0) {
      const over = vector(CUP_AT.x + 0.3, 10.9, CUP_AT.z).sub(turnedBy(LIP, TILT));
      const at = vector(
        between(wand.x, over.x, pours),
        between(wand.y, over.y, pours) + 5 * hop(pours),
        between(wand.z, over.z, gentle(pours * 1.4)) + 13 * hop(pours),
      );
      return at.add(vector(5, 2, 5).multiplyScalar(leaves));
    }
    const held = SCALE_TOP + 8;
    if (steams > 0)
      return vector(
        between(BESIDE.x, wand.x, steams),
        between(held, wand.y, steams) + 4 * hop(steams),
        between(BESIDE.z, wand.z, steams) + 5 * hop(steams),
      );
    return vector(between(AWAY, BESIDE.x, gentle(comes * 1.15)), SCALE_TOP + 9 * (1 - comes) + 8 * lifted, BESIDE.z);
  }

  #movePitcher(time: number, { scene, weight }: Frame<Scene>): void {
    const timing = this.timing;
    const at = this.#pitcherAt(time);
    this.#pitcher.group.visible = timing.part("pitcherOnScale", time) > 0;
    this.#pitcher.hold(at, this.#tilt(time));
    const milk =
      scene === "pour" ? Math.min(1, Math.max(0, weight / AMOUNTS.milk)) : timing.isPast("pour", time) ? 1 : 0;
    const height = 0.5 + 5.4 * milk;
    this.#pitcher.fill(height + 1.6 * timing.done("steam", time));
    const steaming = timing.part("steam", time);
    this.#steam.rise(at.clone().add(vector(0, 10.5, 0)), time, steaming > 0.04 && steaming < 0.97);

    const comes = timing.done("bottleComes", time, -0.3, 1);
    const leaves = timing.done("poured", time, 0, 0.5);
    const TIPPED = 1.95;
    const pours = vector(BESIDE.x - 0.1, 22.5, BESIDE.z);
    this.#bottle.visible = comes > 0 && leaves < 1;
    this.#bottle.rotation.z = TIPPED * tipped(comes, leaves);
    this.#bottle.position
      .copy(pours)
      .sub(turnedBy([0, BOTTLE_MOUTH, 0], TIPPED))
      .add(vector(15 * (1 - comes) + 18 * leaves, 3 * (1 - comes), 0));
    if (scene === "pour" && timing.part("pour", time) < 0.97) this.#milk.run(pours, at.y + height);
  }
}
const TILT = 1.18;
