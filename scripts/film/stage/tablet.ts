import * as THREE from "three";
import type { Finger, Scene } from "../story.ts";
import { TOP } from "./machine.ts";
import { card, glowing, material, put, putFlat, rounded } from "./shapes.ts";
import { between, gentle, type Timing } from "./timing.ts";

/** An iPad mini, but larger than it is, or nobody could read it. */
const LARGER = 1.2;
const WIDTH = 19.54 * LARGER;
const HEIGHT = 13.48 * LARGER;
/** In the page's px. */
const PAGE = { width: 1133, height: 744 };
const CM = (17.65 * LARGER) / PAGE.width;

/** What a caption is about, in the page's px. Yellow, because red means stop in Ritual. */
const LOOK_HERE: readonly { scene: Scene; left: number; top: number; right: number; bottom: number }[] = [
  { scene: "drinkPicked", left: 300, top: 97, right: 870, bottom: 178 },
  { scene: "coffeePicked", left: 464, top: 361, right: 948, bottom: 618 },
];

export class Tablet {
  readonly #group = new THREE.Group();
  readonly #screen = glowing({});
  readonly #finger: THREE.Mesh;
  readonly #ink = glowing({ color: "#ffffff", transparent: true, opacity: 0 });
  readonly #boxes: readonly { scene: Scene; mesh: THREE.Mesh; ink: THREE.Material }[];
  readonly #loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY" });
  #picture: { texture: THREE.Texture; bitmap: ImageBitmap } | undefined;

  constructor(to: THREE.Object3D) {
    this.#group.position.set(TOP.x, TOP.y, TOP.z);
    this.#group.rotation.x = -0.3;
    to.add(this.#group);
    const middle = HEIGHT / 2;
    const body = new THREE.ExtrudeGeometry(rounded(WIDTH - 0.2, HEIGHT - 0.2, 1.45), {
      depth: 0.5,
      bevelSize: 0.1,
      bevelThickness: 0.1,
      bevelSegments: 4,
      curveSegments: 24,
    });
    put(this.#group, body, material("#8b9096", 0.35, 0.85), [0, middle, -0.35]);
    // Each in front of the other by enough for the graphics card to tell, from as far away as the camera is.
    putFlat(this.#group, card(WIDTH - 0.12, HEIGHT - 0.12, 1.5), glowing({ color: "#08090b" }), [0, middle, 0.3]);
    putFlat(this.#group, card(PAGE.width * CM, PAGE.height * CM, 0.45), this.#screen, [0, middle, 0.36]);
    this.#finger = putFlat(this.#group, new THREE.CircleGeometry(0.9, 48), this.#ink, [0, 0, 0.42]);
    this.#boxes = LOOK_HERE.map(({ scene, left, top, right, bottom }) => {
      const [width, height] = [(right - left) * CM, (bottom - top) * CM];
      const shape = rounded(width + 0.44, height + 0.44, 0.62);
      shape.holes.push(rounded(width, height, 0.42));
      const ink = glowing({ color: "#ffd23e", transparent: true, opacity: 0 });
      const at = this.#on((left + right) / 2, (top + bottom) / 2);
      return {
        scene,
        ink,
        mesh: putFlat(this.#group, new THREE.ShapeGeometry(shape, 20), ink, [at.x, at.y, 0.44]),
      };
    });
  }

  #on(x: number, y: number) {
    return { x: (x - PAGE.width / 2) * CM, y: HEIGHT / 2 - (y - PAGE.height / 2) * CM };
  }

  async show(file: string): Promise<void> {
    const bitmap = await this.#loader.loadAsync(file);
    const texture = new THREE.Texture(bitmap);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 16;
    texture.flipY = false;
    texture.needsUpdate = true;
    if (!this.#picture) this.#screen.needsUpdate = true;
    // There are more than a thousand, and they don't fit in a graphics card's memory together.
    this.#picture?.texture.dispose();
    this.#picture?.bitmap.close();
    this.#picture = { texture, bitmap };
    this.#screen.map = texture;
  }

  touch(finger: Finger | undefined): void {
    this.#ink.opacity = 0.6 * gentle(finger?.there ?? 0);
    if (!finger) return;
    const { x, y } = this.#on(finger.x, finger.y);
    this.#finger.position.set(x, y, this.#finger.position.z);
    this.#finger.scale.setScalar(finger.isDown ? 0.82 : between(1.4, 1, gentle(finger.there)));
  }

  move(timing: Timing, time: number): void {
    for (const { scene, mesh, ink } of this.#boxes) {
      const there = timing.done(scene, time, 0.08, 0.22) * (1 - timing.done(scene, time, 0.9, 1));
      mesh.visible = there > 0;
      mesh.scale.setScalar(between(1.12, 1, there));
      ink.opacity = there;
    }
  }
}
