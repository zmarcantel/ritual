// What moves while a phone scans a bag.

import * as THREE from "three";
import { LINK_AT, SCAN, SCAN_CHAPTERS, SHUTTER_AT, TITLE, type ScanScene } from "../scan.ts";
import type { Frame } from "../story.ts";
import { bag, BAG_HEIGHT } from "./beans.ts";
import { CLOSE, Kitchen, mixedShot, WHOLE, type Props, type Shot } from "./kitchen.ts";
import { PHONE, Screen } from "./screen.ts";
import { drawing, vector } from "./shapes.ts";
import { between, gentle } from "./timing.ts";

/** The phone in front of the tablet, and in front of the bag. */
const BOTH: Shot = { from: [-2, 50, 112], at: [-3, 40, 3], view: 17 };
const BAG: Shot = { from: [24, 30, 92], at: [19, 11, 8], view: 26 };
const BAG_AT = vector(15.5, BAG_HEIGHT / 2, 8);
/** Held up to the tablet, which looks at it from the side. */
const HELD: Shot = { from: [6, 50, 114], at: [2.6, 39, 4], view: 21 };
const HELD_AT = vector(15, 39.5, 17);
const HELD_TURN = -2.25;
/** The middle of the phone. */
const AT_TABLET = vector(3.7, 42.2, 30);
const AT_BAG = vector(26.6, 17.5, 36);
/** Where the code is on the tablet's page, in px. */
const CODE = { x: 566, y: 296 };

const { width, height } = PHONE.page;

export class Scan extends Kitchen<ScanScene> {
  readonly #phone = new Screen(this.scene, PHONE);
  readonly #bag = bag(this.scene);
  readonly #view = drawing(width * 2, height * 2);
  readonly #eye = new THREE.PerspectiveCamera(30, width / height, 1, 320);

  constructor(props: Props<ScanScene>) {
    super("scan", SCAN, SCAN_CHAPTERS, props);
  }

  protected async act(time: number, { scene, phone }: Frame<ScanScene>, index: number): Promise<Shot> {
    const { timing } = this;
    const done = (...[name, from, to]: [ScanScene, number?, number?]) => timing.done(name, time, from, to);
    const atTablet = done("phoneComes", -0.2, 0.6) - done("phoneGoes", 0.1, 1);
    const atBag = done("toBag", 0, 0.8) - done("fromBag", 0.1, 1);
    const held = done("holdUp", 0, 0.75) - done("readHere", 0.3, 1);
    this.#bag.position.copy(BAG_AT).lerp(HELD_AT, held);
    this.#bag.rotation.y = between(0.12, HELD_TURN, held);
    this.showTitle(TITLE, done("without", 0, 0.15) - done("without", 0.87, 1));
    const close = mixedShot(WHOLE, CLOSE, done("hello", 0.35, 1));
    const withBag = mixedShot(close, HELD, done("camera", 0, 1) - done("readHere", 0.4, 1));
    const shot = mixedShot(mixedShot(withBag, BOTH, atTablet), BAG, atBag);

    const { group } = this.#phone;
    group.visible = phone !== undefined;
    if (!phone) return shot;
    const comes = done("phoneComes", 0, 1) - done("phoneGoes", 0, 0.8);
    const middle = AT_TABLET.clone()
      .lerp(AT_BAG, atBag)
      .add(vector(7, -27, 6).multiplyScalar(1 - comes));
    // Toward whoever is watching, as if they held it.
    group.position.copy(middle);
    group.lookAt(...shot.from);
    group.position.sub(vector(0, PHONE.height / 2, 0).applyQuaternion(group.quaternion));

    if (["phoneComes", "scansCode", "openLink"].includes(scene) && !this.#isOpen(time)) {
      const code = this.tablet.group.localToWorld(this.tablet.on(CODE.x, CODE.y));
      this.#look(middle, code, 19, () => this.#drawLink(done("scansCode", 0, 0.3)));
      this.#phone.showPicture(this.#view.picture, phone);
    } else if (["toBag", "takePhoto", "flash"].includes(scene) && done("toBag", 0.1, 0.4) > 0.5) {
      this.#look(middle, BAG_AT, 42, () => this.#drawShutter(scene === "flash" ? 1 - done("flash", 0, 1) : 0));
      this.#phone.showPicture(this.#view.picture, phone);
    } else await this.#phone.show(this.picture("phone", index), phone);
    return shot;
  }

  /** From when the finger has touched the link. */
  #isOpen(time: number): boolean {
    return this.timing.part("openLink", time) > 11 / 18;
  }

  /** Draws what the phone's camera sees, and what the phone has on top of that. */
  #look(from: THREE.Vector3, at: THREE.Vector3, view: number, onTop: () => void): void {
    const { pen, show } = this.#view;
    this.#phone.group.visible = false;
    this.#eye.fov = view;
    this.#eye.position.copy(from);
    this.#eye.lookAt(at);
    this.#eye.updateProjectionMatrix();
    const { renderer } = this;
    const whole = renderer.getSize(new THREE.Vector2());
    const part = { width: (whole.height * width) / height, height: whole.height };
    renderer.setViewport(0, 0, part.width, part.height);
    renderer.render(this.scene, this.#eye);
    renderer.setViewport(0, 0, whole.width, whole.height);
    const ratio = renderer.getPixelRatio();
    pen.drawImage(renderer.domElement, 0, 0, part.width * ratio, part.height * ratio, 0, 0, width * 2, height * 2);
    pen.save();
    pen.scale(2, 2);
    onTop();
    pen.restore();
    show();
    this.#phone.group.visible = true;
  }

  #drawLink(there: number): void {
    const { pen } = this.#view;
    pen.globalAlpha = gentle(there);
    pen.strokeStyle = "#ffd23e";
    pen.lineWidth = 4;
    const SIDE = 290;
    const CORNER = 34;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const [left, top] = [width / 2 + (x * SIDE) / 2, height / 2 + (y * SIDE) / 2];
      pen.beginPath();
      pen.moveTo(left - x * CORNER, top);
      pen.lineTo(left, top);
      pen.lineTo(left, top - y * CORNER);
      pen.stroke();
    }
    pen.fillStyle = "#ffd23e";
    pen.beginPath();
    pen.roundRect(LINK_AT.x - 92, LINK_AT.y - 24, 184, 48, 24);
    pen.fill();
    pen.fillStyle = "#15181b";
    pen.font = "600 20px Geist";
    pen.textAlign = "center";
    pen.fillText("Open the link", LINK_AT.x, LINK_AT.y + 7);
  }

  #drawShutter(flash: number): void {
    const { pen } = this.#view;
    pen.fillStyle = "rgb(0 0 0 / 55%)";
    pen.fillRect(0, SHUTTER_AT.y - 62, width, height);
    pen.fillStyle = "#ffffff";
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = 4;
    pen.beginPath();
    pen.arc(SHUTTER_AT.x, SHUTTER_AT.y, 28, 0, Math.PI * 2);
    pen.fill();
    pen.beginPath();
    pen.arc(SHUTTER_AT.x, SHUTTER_AT.y, 36, 0, Math.PI * 2);
    pen.stroke();
    pen.globalAlpha = flash;
    pen.fillRect(0, 0, width, height);
  }
}
