// The kitchen around the recorded screen. `stage.show(seconds)` puts everything where it is at that time, and nothing moves by itself,
// so a picture of the film always comes out the same.

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import font from "../../../src/theme/geist.woff2?url";
import type { Part } from "../part.ts";
import { AMOUNTS, CAPTIONS, FPS, type Frame, type Scene } from "../story.ts";
import { Beans, bag, BAG_MOUTH, tipped } from "./beans.ts";
import { bottle, BOTTLE_MOUTH } from "./bottle.ts";
import { Cup } from "./cup.ts";
import { Steam, Stream } from "./liquids.ts";
import { GROUP, machine, TRAY, WAND } from "./machine.ts";
import { LIP, Pitcher } from "./pitcher.ts";
import { Scale, SCALE_TOP } from "./scale.ts";
import { material, putFlat, vector, type At } from "./shapes.ts";
import { Tablet } from "./tablet.ts";
import { between, gentle, hop, Timing } from "./timing.ts";

export interface Shot {
  readonly from: At;
  readonly at: At;
  /** In degrees, from top to bottom. */
  readonly view: number;
}
const WHOLE: Shot = { from: [12, 52, 122], at: [-1.5, 21.5, 2], view: 27.6 };
const SCREEN: Shot = { from: [-2, 50, 112], at: [-6, 40.7, 3], view: 13.6 };
const LAST: Shot = { from: [-6, 58, 88], at: [-13.3, 7.6, 18.5], view: 18.5 };

/** Where the scale is when it isn't under the group, and where the cup waits. */
const BESIDE = { x: 15, z: 5.5 };
const CUP_AT = { x: -19.3, z: 22 };
/** Outside the picture, to the right. */
const AWAY = 44;

interface Look {
  /** In px. */
  readonly size: { readonly width: number; readonly height: number };
  /** How the film ends. */
  readonly last: Shot;
}
const FILM: Look = { size: { width: 1200, height: 1180 }, last: LAST };
const turnedBy = (point: At, angle: number) => vector(...point).applyAxisAngle(vector(0, 0, 1), angle);
const mixed = (from: At, to: At, part: number): At => [
  between(from[0], to[0], part),
  between(from[1], to[1], part),
  between(from[2], to[2], part),
];

export class Stage {
  readonly seconds: number;
  readonly #frames: readonly Frame[];
  readonly #timing: Timing;
  readonly #renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  readonly #kitchen = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(WHOLE.view, 1, 25, 320);
  readonly #last: Shot;
  readonly #caption = document.createElement("p");
  readonly #tablet: Tablet;
  readonly #scale: Scale;
  readonly #cup: Cup;
  readonly #pitcher: Pitcher;
  readonly #beans: Beans;
  readonly #bag: THREE.Group;
  readonly #bottle: THREE.Group;
  readonly #coffee: Stream;
  readonly #milk: Stream;
  readonly #steam: Steam;

  constructor(frames: readonly Frame[], parts: readonly Part[], { size, last }: Look = FILM) {
    this.#last = last;
    this.#camera.aspect = size.width / size.height;
    this.#frames = frames;
    this.#timing = new Timing(frames);
    this.seconds = frames.length / FPS;
    this.#renderer.setSize(size.width, size.height);
    // Twice as large as in the film, for smooth edges.
    this.#renderer.setPixelRatio(2 * devicePixelRatio);
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.#caption.id = "caption";
    document.body.append(this.#renderer.domElement, this.#caption);

    const kitchen = this.#kitchen;
    this.#light();
    machine(kitchen, parts);
    this.#tablet = new Tablet(kitchen);
    this.#scale = new Scale(kitchen);
    this.#cup = new Cup(kitchen);
    this.#pitcher = new Pitcher(kitchen);
    this.#beans = new Beans(kitchen);
    this.#bag = bag(kitchen);
    this.#bottle = bottle(kitchen);
    this.#coffee = new Stream(kitchen, "#5a2c16", 0.2);
    this.#milk = new Stream(kitchen, "#f6ecd9", 0.28);
    this.#steam = new Steam(kitchen);
  }

  #light(): void {
    const kitchen = this.#kitchen;
    kitchen.background = new THREE.Color("#65747a");
    kitchen.environment = new THREE.PMREMGenerator(this.#renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    kitchen.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight("#fff4e4", 2.4);
    sun.position.set(-32, 70, 55);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 60, bottom: -40, far: 180 });
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.radius = 7;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.06;
    kitchen.add(sun);
    const counter = putFlat(kitchen, new THREE.PlaneGeometry(400, 300), material("#9a6b43", 0.62), [0, 0, 60]);
    counter.receiveShadow = true;
    counter.rotation.x = -Math.PI / 2;
    const back = putFlat(kitchen, new THREE.PlaneGeometry(400, 200), material("#65747a", 1), [0, 60, -62]);
    back.receiveShadow = true;
  }

  async show(seconds: number): Promise<void> {
    const index = Math.min(this.#frames.length - 1, Math.max(0, Math.round(seconds * FPS)));
    const frame = this.#frames[index]!;
    // A hair later, so that a scene has begun with its first picture.
    const time = index / FPS + 0.0001;
    await this.#tablet.show(`screen/${String(index).padStart(4, "0")}.jpg`);
    this.#tablet.touch(frame.finger);
    this.#tablet.move(this.#timing, time);
    this.#caption.textContent = this.#captionAt(frame.scene);
    this.#scale.say(frame.weight);
    this.#look(time);
    this.#moveScale(time);
    this.#moveBeans(time);
    this.#moveCup(time, frame);
    this.#movePitcher(time, frame);
    this.#renderer.render(this.#kitchen, this.#camera);
  }

  #captionAt(scene: Scene): string {
    let caption = "";
    for (const [name, said] of Object.entries(CAPTIONS)) {
      caption = said ?? caption;
      if (name === scene) break;
    }
    return caption;
  }

  /** Close to the screen when it's about that, and at the end close to the cup. */
  #look(time: number): void {
    const done = (...of: Parameters<Timing["done"]> extends [infer S, number, ...infer R] ? [S, ...R] : never) => {
      const [scene, from, to] = of;
      return this.#timing.done(scene, time, from, to);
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
    this.#camera.fov = between(between(WHOLE.view, SCREEN.view, part), this.#last.view, last);
    this.#camera.position.set(...mixed(mixed(WHOLE.from, SCREEN.from, part), this.#last.from, last));
    this.#camera.lookAt(...mixed(mixed(WHOLE.at, SCREEN.at, part), this.#last.at, last));
    this.#camera.updateProjectionMatrix();
  }

  /** Beside the machine, then under the cup, and back. */
  #moveScale(time: number): void {
    const there = this.#timing.done("scaleToTray", time, 0, 0.95);
    const back = this.#timing.done("scaleBack", time, 0.05, 0.95);
    const part = there - back;
    const up = hop(back > 0 ? back : there);
    this.#scale.group.position.set(
      between(BESIDE.x, GROUP.x, part),
      between(0, TRAY, gentle(part * 1.6)) + 2.5 * up,
      between(BESIDE.z, GROUP.z, part) + 9 * up,
    );
  }

  #moveBeans(time: number): void {
    const timing = this.#timing;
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

  #moveCup(time: number, { scene, weight }: Frame): void {
    const timing = this.#timing;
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
    const timing = this.#timing;
    return TILT * timing.done("drink", time, 0.3, 0.48) * (1 - 0.75 * timing.done("drink", time, 0.9, 1));
  }

  /** On the scale, in the hand, at the wand, and over the cup. */
  #pitcherAt(time: number): THREE.Vector3 {
    const timing = this.#timing;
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

  #movePitcher(time: number, { scene, weight }: Frame): void {
    const timing = this.#timing;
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

const read = async <T>(file: string): Promise<T> => (await (await fetch(file)).json()) as T;

/** With the last recording on the tablet, and what's in Ritual's own font ready to be drawn. */
export async function openStage(look?: Look): Promise<Stage> {
  const face = new FontFace("Geist", `url(${font})`, { weight: "100 900" });
  document.fonts.add(await face.load());
  return new Stage(await read<Frame[]>("frames.json"), await read<Part[]>("de1xl.json"), look);
}
