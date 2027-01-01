// What everything on the stage is made of. All lengths are in cm.

import * as THREE from "three";

export const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const material = (
  color: string,
  roughness: number,
  metalness = 0,
  more: THREE.MeshStandardMaterialParameters = {},
) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
/** As bright as it is, whatever the light, as a screen is. */
export const glowing = (more: THREE.MeshBasicMaterialParameters) =>
  new THREE.MeshBasicMaterial({ toneMapped: false, ...more });

export type At = readonly [x: number, y: number, z: number];

export function put(
  to: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  of: THREE.Material | THREE.Material[],
  at: At = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, of);
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}

/** A screen or a sign. It throws no shadow. */
export function putFlat(
  to: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  of: THREE.Material,
  at: At = [0, 0, 0],
): THREE.Mesh {
  const mesh = put(to, geometry, of, at);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function rounded(width: number, height: number, radius: number): THREE.Shape {
  const [x, y] = [width / 2 - radius, height / 2 - radius];
  const shape = new THREE.Shape();
  shape.absarc(x, -y, radius, -Math.PI / 2, 0);
  shape.absarc(x, y, radius, 0, Math.PI / 2);
  shape.absarc(-x, y, radius, Math.PI / 2, Math.PI);
  shape.absarc(-x, -y, radius, Math.PI, Math.PI * 1.5);
  return shape;
}

/** A rounded rectangle that a picture fits on. */
export function card(width: number, height: number, radius: number): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(rounded(width, height, radius), 24);
  const { position, uv } = geometry.attributes;
  for (let corner = 0; corner < position!.count; corner++)
    uv!.setXY(corner, position!.getX(corner) / width + 0.5, position!.getY(corner) / height + 0.5);
  return geometry;
}

type Outline = readonly (readonly [radius: number, y: number])[];
const points = (outline: Outline) => outline.map(([radius, y]) => new THREE.Vector2(radius, y));
/** Turned on a lathe, with corners. */
export const turned = (outline: Outline) => new THREE.LatheGeometry(points(outline), 96);
/** The same, with a smooth line through the points. */
export function thrown(outline: Outline): THREE.BufferGeometry {
  const smooth = new THREE.SplineCurve(points(outline)).getPoints(90);
  for (const point of smooth) point.x = Math.max(0, point.x);
  return new THREE.LatheGeometry(smooth, 96);
}

/** How far out and how high a wall is at an angle. 0 is to the right, and half a turn is to the left. */
export type Ring = (angle: number) => readonly [radius: number, y: number];
/** A wall through these rings, for what isn't the same all around. */
export function wall(rings: readonly Ring[]): THREE.BufferGeometry {
  const AROUND = 128;
  const corners: number[] = [];
  const triangles: number[] = [];
  for (const ring of rings)
    for (let step = 0; step <= AROUND; step++) {
      const angle = (step / AROUND) * Math.PI * 2;
      const [radius, y] = ring(angle);
      corners.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }
  for (let ring = 0; ring < rings.length - 1; ring++)
    for (let step = 0; step < AROUND; step++) {
      const here = ring * (AROUND + 1) + step;
      const above = here + AROUND + 1;
      triangles.push(here, above, here + 1, here + 1, above, above + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

/** Something to draw on, and the picture that's made of it. Draw first, then call `show`. */
export function drawing(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser can't draw.");
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 16;
  return { pen, picture, show: () => void (picture.needsUpdate = true) };
}
