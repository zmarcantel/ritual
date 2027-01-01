import * as THREE from "three";
import { drawing, material, putFlat } from "./shapes.ts";

/** Something that runs straight down. */
export class Stream {
  readonly #mesh: THREE.Mesh;

  constructor(to: THREE.Object3D, color: string, radius: number) {
    this.#mesh = putFlat(to, new THREE.CylinderGeometry(radius, radius * 0.75, 1, 16), material(color, 0.3));
    this.stop();
  }

  run(from: THREE.Vector3, down: number): void {
    const length = from.y - down;
    this.#mesh.visible = length > 0.05;
    this.#mesh.scale.y = Math.max(0.01, length);
    this.#mesh.position.set(from.x, down + length / 2, from.z);
  }
  stop(): void {
    this.#mesh.visible = false;
  }
}

const PUFFS = 14;

export class Steam {
  readonly #puffs: readonly THREE.Sprite[];

  constructor(to: THREE.Object3D) {
    const { pen, picture } = drawing(128, 128);
    const soft = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    soft.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    soft.addColorStop(1, "rgba(255, 255, 255, 0)");
    pen.fillStyle = soft;
    pen.fillRect(0, 0, 128, 128);
    this.#puffs = Array.from({ length: PUFFS }, () => {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture, transparent: true, depthWrite: false }));
      to.add(puff);
      return puff;
    });
  }

  rise(from: THREE.Vector3, time: number, isOn: boolean): void {
    for (const [index, puff] of this.#puffs.entries()) {
      const risen = (time * 0.8 + index / PUFFS) % 1;
      puff.visible = isOn;
      puff.position.set(from.x + Math.sin(index * 7) * 2.4, from.y + risen * 8, from.z + 1 + Math.cos(index * 5) * 2);
      puff.scale.setScalar(2.4 + risen * 4.5);
      puff.material.opacity = 0.5 * (1 - risen) * Math.min(1, risen * 5);
    }
  }
}
