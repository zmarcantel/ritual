import * as THREE from "three";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { drawing, material, put, thrown } from "./shapes.ts";

/** How far out something is at a height, from a few heights. */
type Heights = readonly (readonly [y: number, radius: number])[];
function radiusAt(y: number, heights: Heights): number {
  let [lastY, last] = heights[0]!;
  for (const [nextY, next] of heights) {
    if (y <= nextY) return nextY === lastY ? next : last + ((next - last) * (y - lastY)) / (nextY - lastY);
    [lastY, last] = [nextY, next];
  }
  return last;
}
const OUTSIDE: Heights = [
  [1.5, 3.5],
  [2.1, 3.75],
  [3.9, 4.45],
  [5.4, 4.98],
  [6.4, 5.24],
];
const INSIDE: Heights = [
  [0.95, 1.2],
  [1.1, 2.5],
  [2, 3.55],
  [3.6, 4.2],
  [5.3, 4.62],
  [6.4, 4.86],
];
const COFFEE = new THREE.Color("#5b2e17");
const WITH_MILK = new THREE.Color("#a5683a");

/**
 * With the measures of a notNeutral Lino for small lattes: 67mm high, 57mm wide at its foot, 98mm inside, and 140mm with its handle.
 */
export class Cup {
  readonly group = new THREE.Group();
  readonly #surface = drawing(512, 512);
  readonly #drink: THREE.Mesh;

  constructor(to: THREE.Object3D) {
    to.add(this.group);
    this.group.rotation.y = -0.25;
    const china = new THREE.MeshPhysicalMaterial({
      color: "#f4f3ef",
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      side: THREE.DoubleSide,
    });
    const body = thrown([
      [2.45, 0.35],
      [2.6, 0],
      [2.86, 0.02],
      [3.05, 0.45],
      [3.75, 2.1],
      [4.45, 3.9],
      [4.98, 5.4],
      [5.24, 6.4],
      [5.2, 6.66],
      [5.02, 6.68],
      [4.9, 6.45],
      [4.68, 5.3],
      [4.25, 3.6],
      [3.6, 2],
      [2.6, 1.1],
      [0, 0.95],
    ]);
    put(this.group, body, china);
    put(this.group, handle(), china);
    const top = material("#ffffff", 0.35, 0, { map: this.#surface.picture });
    this.#drink = put(this.group, new THREE.CircleGeometry(1, 80), top);
    this.#drink.castShadow = false;
    this.#drink.rotation.x = -Math.PI / 2;
  }

  /** How high the drink is, how much of it is milk, and how large the heart is, the last two from 0 to 1. */
  fill(height: number, milk: number, heart: number): void {
    this.#drink.visible = height > 0.98;
    this.#drink.position.y = height;
    this.#drink.scale.setScalar(radiusAt(height, INSIDE));
    const { pen, show } = this.#surface;
    const color = COFFEE.clone().lerp(WITH_MILK, milk);
    const shade = pen.createRadialGradient(256, 256, 60, 256, 256, 256);
    shade.addColorStop(0, `#${color.getHexString()}`);
    shade.addColorStop(1, `#${color.multiplyScalar(0.72).getHexString()}`);
    pen.fillStyle = shade;
    pen.fillRect(0, 0, 512, 512);
    if (heart > 0) drawHeart(pen, heart);
    show();
  }
}

/** Flat where it leaves the rim, and wider there. */
function handle(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(5.14, 6.5);
  shape.bezierCurveTo(5.8, 6.62, 6.8, 6.72, 7.6, 6.5);
  shape.bezierCurveTo(8.9, 6.1, 9, 4.9, 8.3, 3.9);
  shape.bezierCurveTo(7.5, 2.8, 5.8, 2.5, 3.74, 1.85);
  for (const [x, y] of [
    [3.97, 2.5],
    [4.5, 3.8],
    [4.96, 5.1],
  ] as const)
    shape.lineTo(x, y);
  const finger = new THREE.Path();
  finger.moveTo(5.35, 5.5);
  finger.bezierCurveTo(5.9, 6, 7.3, 6.05, 7.75, 5.55);
  finger.bezierCurveTo(8.1, 5, 7.5, 4.1, 6.8, 3.75);
  finger.bezierCurveTo(6.1, 3.4, 5.3, 3.2, 4.75, 3.15);
  finger.bezierCurveTo(4.9, 4, 5.1, 4.8, 5.35, 5.5);
  shape.holes.push(finger);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.5,
    bevelSize: 0.08,
    bevelThickness: 0.3,
    bevelSegments: 6,
    curveSegments: 24,
  });
  geometry.translate(0, 0, -0.25);
  const corners = geometry.attributes.position!;
  for (let corner = 0; corner < corners.count; corner++) {
    const [x, y] = [corners.getX(corner), corners.getY(corner)];
    const z = corners.getZ(corner) * (1 + 1.9 * Math.max(0, 1 - (x - 4.9) / 2) * Math.max(0, (y - 4.8) / 1.8));
    corners.setZ(corner, z);
    // Never further in than the middle of the cup's wall.
    const nearest = radiusAt(y, OUTSIDE) - 0.1;
    if (Math.hypot(x, z) < nearest) corners.setX(corner, Math.sqrt(nearest ** 2 - z ** 2));
  }
  geometry.deleteAttribute("uv");
  return toCreasedNormals(mergeVertices(geometry, 0.01), 1.1);
}

function drawHeart(pen: CanvasRenderingContext2D, size: number): void {
  const heart = () => {
    pen.beginPath();
    pen.moveTo(0, 165);
    pen.bezierCurveTo(-60, 90, -170, 40, -165, -50);
    pen.bezierCurveTo(-160, -135, -45, -150, 0, -75);
    pen.bezierCurveTo(45, -150, 160, -135, 165, -50);
    pen.bezierCurveTo(170, 40, 60, 90, 0, 165);
  };
  pen.save();
  pen.translate(256, 262);
  pen.scale(size, size);
  pen.fillStyle = "#fbf5ea";
  heart();
  pen.fill();
  pen.strokeStyle = `#${WITH_MILK.getHexString()}`;
  pen.lineWidth = 9;
  for (const smaller of [0.72, 0.46]) {
    pen.save();
    pen.translate(0, -8);
    pen.scale(smaller, smaller);
    heart();
    pen.stroke();
    pen.restore();
  }
  pen.restore();
}
