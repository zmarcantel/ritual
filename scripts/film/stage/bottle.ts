import * as THREE from "three";
import { material, put, turned } from "./shapes.ts";

/** Above its middle. */
export const BOTTLE_MOUTH = 8.6;

export function bottle(to: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  to.add(group);
  const body = turned([
    [0, -9],
    [3.3, -9],
    [3.6, -8.6],
    [3.6, 3],
    [1.5, 7],
    [1.5, BOTTLE_MOUTH],
    [0, BOTTLE_MOUTH],
  ]);
  put(group, body, material("#f3f1ec", 0.45));
  put(group, new THREE.CylinderGeometry(3.66, 3.66, 5.4, 48), material("#86b4e2", 0.5), [0, -3, 0]);
  const rim = put(group, new THREE.TorusGeometry(1.5, 0.25, 10, 32), material("#5b91c9", 0.5), [0, 8.4, 0]);
  rim.rotation.x = Math.PI / 2;
  return group;
}
