import * as THREE from "three";
import type { Part } from "../part.ts";
import { material, put } from "./shapes.ts";

/** The middle of its front edge stands here, with the counter at 0. */
const AT = { x: -6, y: 10.5, z: -20 };
export const TRAY = AT.y + 0.05;
/** Where coffee comes out. */
export const GROUP = { x: AT.x - 2.6, y: AT.y + 13.6, z: AT.z + 30 };
/** Where the steam wand ends. */
export const WAND = { x: AT.x + 8.5, y: AT.y, z: AT.z + 35 };
/** The top edge, where the tablet stands. */
export const TOP = { x: AT.x, y: AT.y + 23.2, z: AT.z + 23 };

const black = material("#121416", 0.5, 0.2);
const dark = material("#191b1e", 0.6, 0.1);
const glass = material("#08090a", 0.4);
const plastic = material("#0c0d0f", 0.3, 0.05);
const rubber = material("#111214", 0.55);
const steel = material("#d9dcdf", 0.2, 1);
const grid = material("#85898c", 0.42, 0.9);
const light = material("#e8ecee", 0.4, 0, { emissive: "#8a9094" });

/** The model has hardly any colors, so these are from photos. Three parts can only be told apart by their number. */
function materialOf({ number, name, isLight, corners, triangles }: Part): THREE.Material {
  if (number === 221) return rubber;
  if (number === 169) return light;
  if (number === 168) return glass;
  if (/Cover|Legs|Chassis|Bracket|Face/.test(name)) return black;
  if (/Controller|Feet/.test(name)) return dark;
  if (/Drip Tray/.test(name)) return triangles.length > 300_000 ? grid : dark;
  if (/Portafilter/.test(name)) return corners.some((value, index) => index % 3 === 2 && value > 44) ? plastic : steel;
  if (/Group Head|Steam Wand|Tip/.test(name)) return steel;
  return isLight ? steel : dark;
}

export function machine(to: THREE.Object3D, parts: readonly Part[]): void {
  const group = new THREE.Group();
  group.position.set(AT.x, AT.y, AT.z);
  to.add(group);
  for (const part of parts) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(part.corners, 3));
    geometry.setIndex([...part.triangles]);
    if (part.normals.length > 0) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(part.normals, 3));
    else geometry.computeVertexNormals();
    put(group, geometry, materialOf(part));
  }
}
