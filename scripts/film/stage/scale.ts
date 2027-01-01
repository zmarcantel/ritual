import * as THREE from "three";
import { card, drawing, glowing, material, put, putFlat } from "./shapes.ts";

/** How high something stands that's on it. */
export const SCALE_TOP = 3.24;

/** A scale that doesn't exist, with numbers that can be read from where the camera is. */
export class Scale {
  readonly group = new THREE.Group();
  readonly #display = drawing(760, 230);

  constructor(to: THREE.Object3D) {
    to.add(this.group);
    const side = new THREE.Shape(
      [
        [-7, 0],
        [8.6, 0],
        [8.6, 0.7],
        [5.6, 3],
        [-7, 3],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    const body = new THREE.ExtrudeGeometry(side, {
      depth: 13.4,
      bevelSize: 0.22,
      bevelThickness: 0.22,
      bevelSegments: 4,
    });
    body.translate(0, 0, -6.7);
    body.rotateY(-Math.PI / 2);
    put(this.group, body, material("#a9aeb3", 0.42, 0.55));
    const plate = putFlat(this.group, card(12.6, 11.4, 0.8), material("#24272b", 0.7), [0, 3.235, -0.9]);
    plate.receiveShadow = true;
    plate.rotation.x = -Math.PI / 2;
    const front = putFlat(this.group, card(11, 3.3, 0.5), glowing({ map: this.#display.picture }), [0, 2.06, 7.27]);
    front.rotation.x = -Math.atan2(3, 2.3);
  }

  say(weight: number): void {
    const { pen, show } = this.#display;
    const number = (Math.abs(weight) < 0.05 ? 0 : weight).toFixed(1).replace("-", "−");
    pen.fillStyle = "#0b0d0f";
    pen.fillRect(0, 0, 760, 230);
    pen.fillStyle = "#ffffff";
    pen.font = "600 190px Geist";
    const { width } = pen.measureText(number);
    const left = (760 - width - 75) / 2;
    pen.fillText(number, left, 182);
    pen.fillStyle = "#9aa2a9";
    pen.font = "600 110px Geist";
    pen.fillText("g", left + width + 12, 182);
    show();
  }
}
