import * as THREE from "three";
import { FRIEND_BLEND } from "../coffees.ts";
import { drawing, material, put, thrown, vector } from "./shapes.ts";
import { between, gentle } from "./timing.ts";

const COUNT = 190;
/** How much of the time it takes one to fall. */
const FALL = 0.1;

/** The same numbers every time, so that the film is too. */
function numbers(): () => number {
  let last = 7;
  return () => (last = (last * 16_807) % 2_147_483_647) / 2_147_483_647;
}

/** A bowl to weigh beans in, and the beans. */
export class Beans {
  readonly bowl = new THREE.Group();
  readonly #mesh: THREE.InstancedMesh;
  readonly #beans: readonly { rest: THREE.Vector3; spread: THREE.Vector3; turn: THREE.Quaternion; start: number }[];

  constructor(to: THREE.Object3D) {
    to.add(this.bowl);
    const shape = thrown([
      [0, 0],
      [2.6, 0],
      [3.1, 0.25],
      [4.1, 1.6],
      [4.5, 2.9],
      [4.36, 2.95],
      [3.9, 1.7],
      [3, 0.5],
      [2.4, 0.3],
      [0, 0.3],
    ]);
    put(this.bowl, shape, material("#d9b36c", 0.35, 0.1, { side: THREE.DoubleSide }));
    this.#mesh = new THREE.InstancedMesh(bean(), material("#5a3218", 0.42), COUNT);
    this.#mesh.castShadow = true;
    this.#mesh.receiveShadow = true;
    this.#mesh.frustumCulled = false;
    to.add(this.#mesh);
    const random = numbers();
    this.#beans = Array.from({ length: COUNT }, (_, index) => {
      const part = index / COUNT;
      const y = 0.55 + 2.9 * part ** 0.9;
      // As far as the bowl goes, and above it a heap.
      const room = y < 2.9 ? 1.9 + y * 0.66 : 3.8 - (y - 2.9) * 3.2;
      const out = room * Math.sqrt(random());
      const angle = random() * Math.PI * 2;
      const turn = new THREE.Euler(random() * 6, random() * 6, random() * 6);
      return {
        rest: vector(Math.cos(angle) * out, y - 0.06 * out, Math.sin(angle) * out),
        spread: vector(1.2 * (random() - 0.5), 0.6 * (random() - 0.5), 2 * (random() - 0.5)),
        turn: new THREE.Quaternion().setFromEuler(turn),
        start: part * (1 - FALL),
      };
    });
  }

  /** `poured` is below 0 before the first falls, and above 1 once all are in the bowl. */
  fall(mouth: THREE.Vector3, poured: number): void {
    const matrix = new THREE.Matrix4();
    const at = new THREE.Vector3();
    for (const [index, { rest, spread, turn, start }] of this.#beans.entries()) {
      const fallen = Math.min(1, (poured - start) / FALL);
      const isThere = fallen >= 0 && this.bowl.visible;
      const from = mouth.clone().add(spread);
      const to = this.bowl.position.clone().add(rest);
      at.set(between(from.x, to.x, fallen), between(from.y, to.y, fallen ** 2), between(from.z, to.z, fallen));
      this.#mesh.setMatrixAt(index, matrix.compose(at, turn, vector(1, 1, 1).multiplyScalar(isThere ? 1 : 0)));
    }
    this.#mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Half an egg, with a fold. */
function bean(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  geometry.scale(0.52, 0.34, 0.38);
  const corners = geometry.attributes.position!;
  for (let corner = 0; corner < corners.count; corner++)
    if (corners.getY(corner) > 0 && Math.abs(corners.getZ(corner)) < 0.09)
      corners.setY(corner, corners.getY(corner) - 0.09);
  geometry.computeVertexNormals();
  return geometry;
}

/** How far its opening is above its middle. */
export const BAG_MOUTH = 8.4;
export const BAG_HEIGHT = 17;
const BAG = { width: 11.5, height: BAG_HEIGHT, depth: 6.4 };

/** The bag as Ritual draws it, but round. */
export function bag(to: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  to.add(group);
  const geometry = new THREE.BoxGeometry(BAG.width, BAG.height, BAG.depth, 12, 24, 8);
  const corners = geometry.attributes.position!;
  for (let corner = 0; corner < corners.count; corner++) {
    const [x, z] = [corners.getX(corner), corners.getZ(corner)];
    const up = corners.getY(corner) / BAG.height + 0.5;
    const belly = 0.45 * Math.cos((x / BAG.width) * Math.PI) * Math.sin(Math.PI * up);
    corners.setZ(corner, z * (1 - 0.86 * up ** 1.7) + (z < 0 ? -belly : belly));
  }
  geometry.computeVertexNormals();
  const plain = material(FRIEND_BLEND.color, 0.5);
  const sides = material("#e88fb4", 0.55);
  const front = material("#ffffff", 0.5, 0, { map: frontOf(FRIEND_BLEND) });
  put(group, geometry, [sides, sides, plain, plain, front, plain]);
  return group;
}

function frontOf({ color, art, brand, name }: typeof FRIEND_BLEND): THREE.Texture {
  const [WIDE, HIGH] = [6, 8];
  const { pen, picture } = drawing(100 * WIDE, 100 * HIGH);
  pen.fillStyle = color;
  pen.fillRect(0, 0, 100 * WIDE, 100 * HIGH);
  for (const piece of art) {
    pen.fillStyle = piece.color;
    pen.beginPath();
    if (piece.shape === "polygon") for (const [x, y] of piece.points) pen.lineTo(x * WIDE, y * HIGH);
    else {
      const [right, down] = [(piece.width / 2) * WIDE, (piece.height / 2) * HIGH];
      pen.ellipse(piece.left * WIDE + right, piece.top * HIGH + down, right, down, 0, 0, Math.PI * 2);
    }
    pen.fill();
  }
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  for (const { text, color: ink, left, top, width, height } of [brand, name]) {
    pen.fillStyle = ink;
    pen.font = `900 ${height * HIGH}px Geist`;
    pen.fillText(text, (left + width / 2) * WIDE, (top + height / 2) * HIGH, width * WIDE);
  }
  return picture;
}

/** How a bag or a bottle is tipped while it comes, pours and goes. */
export const tipped = (comes: number, goes: number) => gentle((comes - 0.3) / 0.7) * (1 - gentle(goes / 0.55));
