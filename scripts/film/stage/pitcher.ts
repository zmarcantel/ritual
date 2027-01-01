import * as THREE from "three";
import { material, put, putFlat, wall, type Ring } from "./shapes.ts";

/** Where milk leaves it, from the middle of its foot. Its lip is to the left. */
export const LIP = [-4.62, 11.85, 0] as const;

/** 1 at the lip, and 0 from `width` away from it, as an angle. */
const lip = (angle: number, width: number) => Math.max(0, 1 - Math.abs(angle - Math.PI) / width) ** 2;
/** The rim is higher at the lip's side. */
const lean = (angle: number) => -Math.cos(angle);
const radius = (y: number) => (y < 0.9 ? 4.05 - 0.9 * (1 - y / 0.9) ** 2.4 : 4.05 - 0.45 * Math.min(1, (y - 0.9) / 9));

/** A part of the way up its side, and how much further in. */
const side =
  (part: number, inwards = 0): Ring =>
  (angle) => {
    const y = part * (11 + 0.5 * lean(angle) + 0.55 * lip(angle, 0.5));
    const out = 1.15 * lip(angle, 0.62) * Math.max(0, (part - 0.62) / 0.38) ** 1.6;
    return [radius(Math.min(y, 10.5)) - inwards + out, y];
  };

/** After the handleless jug from Subminimal: dark steel, with a sleeve of rubber that leans the same way. */
export class Pitcher {
  readonly group = new THREE.Group();
  readonly #tipped = new THREE.Group();
  readonly #milk: THREE.Mesh;

  constructor(to: THREE.Object3D) {
    to.add(this.group);
    this.group.add(this.#tipped);
    const both = { side: THREE.DoubleSide };
    const up = [0, 0.008, 0.02, 0.04, 0.06, 0.085, 0.15, 0.3, 0.5, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.96, 1];
    const outside: Ring[] = [() => [0, 0], () => [3, 0], ...up.map((part) => side(part))];
    put(this.#tipped, wall(outside), material("#4a4e54", 0.42, 0.45, both));
    const down = [1, 0.96, 0.9, 0.82, 0.74, 0.6, 0.3, 0.08];
    const inside: Ring[] = [...down.map((part) => side(part, 0.14)), () => [0, 0.5]];
    put(this.#tipped, wall(inside), material("#b9bdc1", 0.34, 0.95, both));
    put(this.#tipped, sleeve(), material("#141517", 0.78, 0, both));
    this.#milk = putFlat(this.#tipped, new THREE.CylinderGeometry(3.6, 3.6, 0.05, 64), material("#f8f0e0", 0.45));
  }

  /** `tilt` is an angle to the left. */
  hold(at: THREE.Vector3, tilt: number): void {
    this.group.position.copy(at);
    this.#tipped.rotation.z = tilt;
  }

  /** How high its milk is. Milk in a tipped pitcher can't be seen from where the camera is. */
  fill(height: number): void {
    this.#milk.visible = height > 0.55 && this.#tipped.rotation.z < 0.05;
    this.#milk.position.y = height;
  }
}

function sleeve(): THREE.BufferGeometry {
  const top = (angle: number) => 8.5 + 0.85 * lean(angle) - 0.5 * lip(angle, 0.9);
  const bottom = (angle: number) => 3.9 + 0.85 * lean(angle);
  /** Something to hold it by, at the back. */
  const back = (angle: number) => Math.max(0, Math.cos(angle));
  const at =
    (height: (angle: number) => number, out: (angle: number) => number): Ring =>
    (angle) => {
      const y = height(angle);
      return [radius(y) + out(angle) + 0.3 * lip(angle, 0.62) * Math.max(0, (y - 7) / 3), y];
    };
  return wall([
    at(bottom, () => 0.02),
    at(bottom, () => 0.24),
    at(
      (angle) => (bottom(angle) + top(angle)) / 2,
      () => 0.24,
    ),
    at(
      (angle) => top(angle) - 0.7,
      () => 0.26,
    ),
    at(
      (angle) => top(angle) - 0.25,
      (angle) => 0.34 + 0.3 * back(angle),
    ),
    at(top, (angle) => 0.3 + 0.38 * back(angle)),
    at(top, () => 0.02),
  ]);
}
