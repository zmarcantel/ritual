import * as THREE from "three";
import type { Finger, Mark, OnScreen } from "../story.ts";
import { card, glowing, material, put, putFlat, rounded } from "./shapes.ts";
import { between, gentle } from "./timing.ts";

/** A tablet or a phone, in cm, and the page that's on it, in px. */
interface Model {
  readonly width: number;
  readonly height: number;
  /** Of its corners. */
  readonly round: number;
  readonly page: { readonly width: number; readonly height: number; readonly round: number };
  /** Of one px. */
  readonly px: number;
}

/** They're larger than they are, or nobody could read them. */
const LARGER = { tablet: 1.2, phone: 1.42 };
/** An iPad mini. */
export const TABLET: Model = {
  width: 19.54 * LARGER.tablet,
  height: 13.48 * LARGER.tablet,
  round: 1.5,
  page: { width: 1133, height: 744, round: 0.45 },
  px: (17.65 * LARGER.tablet) / 1133,
};
/** The phone's own clock and buttons aren't on the page, so there's room for them above and below it. */
export const PHONE: Model = {
  width: 7.15 * LARGER.phone,
  height: 14.96 * LARGER.phone,
  round: 1.55,
  page: { width: 390, height: 760, round: 0.1 },
  px: (6.75 * LARGER.phone) / 390,
};

/** Yellow, because red means stop in Ritual. */
const MARK = "#ffd23e";

/** Something with a page on it, and what touches it. Its origin is the middle of its lower edge. */
export class Screen {
  readonly group = new THREE.Group();
  readonly #model: Model;
  readonly #page = glowing({});
  readonly #finger: THREE.Mesh;
  readonly #ink = glowing({ color: "#ffffff", transparent: true, opacity: 0 });
  readonly #mark: THREE.Mesh;
  readonly #markInk = glowing({ color: MARK, transparent: true, opacity: 0 });
  readonly #loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY" });
  #shown: { texture: THREE.Texture; bitmap: ImageBitmap } | undefined;

  constructor(to: THREE.Object3D, model: Model) {
    this.#model = model;
    to.add(this.group);
    const { width, height, round, page, px } = model;
    const middle = height / 2;
    const body = new THREE.ExtrudeGeometry(rounded(width - 0.2, height - 0.2, round - 0.05), {
      depth: 0.5,
      bevelSize: 0.1,
      bevelThickness: 0.1,
      bevelSegments: 4,
      curveSegments: 24,
    });
    put(this.group, body, material("#8b9096", 0.35, 0.85), [0, middle, -0.35]);
    // Each in front of the other by enough for the graphics card to tell, from as far away as the camera is.
    putFlat(this.group, card(width - 0.12, height - 0.12, round), glowing({ color: "#08090b" }), [0, middle, 0.3]);
    putFlat(this.group, card(page.width * px, page.height * px, page.round), this.#page, [0, middle, 0.36]);
    this.#finger = putFlat(this.group, new THREE.CircleGeometry(0.9, 48), this.#ink, [0, 0, 0.42]);
    this.#mark = putFlat(this.group, new THREE.BufferGeometry(), this.#markInk, [0, 0, 0.44]);
  }

  /** Where something on the page is, seen from the screen's origin. */
  on(x: number, y: number): THREE.Vector3 {
    const { height, page, px } = this.#model;
    return new THREE.Vector3((x - page.width / 2) * px, height / 2 - (y - page.height / 2) * px, 0.4);
  }

  async show(file: string, { finger, mark }: OnScreen): Promise<void> {
    const bitmap = await this.#loader.loadAsync(file);
    const texture = new THREE.Texture(bitmap);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 16;
    texture.flipY = false;
    texture.needsUpdate = true;
    // There are more than a thousand, and they don't fit in a graphics card's memory together.
    this.#shown?.texture.dispose();
    this.#shown?.bitmap.close();
    this.#shown = { texture, bitmap };
    this.#put(texture);
    this.#touch(finger);
    this.#point(mark);
  }
  /** Something else than a page, such as what its camera sees. */
  showPicture(picture: THREE.Texture, { finger }: OnScreen): void {
    this.#put(picture);
    this.#touch(finger);
  }

  #put(texture: THREE.Texture): void {
    if (!this.#page.map) this.#page.needsUpdate = true;
    this.#page.map = texture;
  }

  #touch(finger: Finger | undefined): void {
    this.#ink.opacity = 0.6 * gentle(finger?.there ?? 0);
    if (!finger) return;
    const { x, y } = this.on(finger.x, finger.y);
    this.#finger.position.set(x, y, this.#finger.position.z);
    this.#finger.scale.setScalar(finger.isDown ? 0.82 : between(1.4, 1, gentle(finger.there)));
  }

  #point(mark: Mark | undefined): void {
    this.#mark.visible = mark !== undefined && mark.there > 0;
    if (!mark) return;
    const { px } = this.#model;
    const [width, height] = [(mark.right - mark.left) * px, (mark.bottom - mark.top) * px];
    const shape = rounded(width + 0.44, height + 0.44, 0.62);
    shape.holes.push(rounded(width, height, 0.42));
    this.#mark.geometry.dispose();
    this.#mark.geometry = new THREE.ShapeGeometry(shape, 20);
    const { x, y } = this.on((mark.left + mark.right) / 2, (mark.top + mark.bottom) / 2);
    this.#mark.position.set(x, y, this.#mark.position.z);
    this.#mark.scale.setScalar(between(1.12, 1, mark.there));
    this.#markInk.opacity = mark.there;
  }
}
