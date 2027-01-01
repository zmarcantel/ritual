// Decent publishes a CAD model of the DE1XL, for people who make things that fit it: https://decentespresso.com/overview. It isn't in
// this repository, because Decent doesn't say under which license it is.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import openCascade from "occt-import-js";
import type { Part } from "./part.ts";

const MODEL = "https://decentespresso.com/img/DE1XLV14.STEP";
const SHA256 = "565778bdc23af91129aeb4a9ea2c9f43d472c2cb6ff813f83b207e0ea7835a66";

/** What's inside, what nobody would see, and the tablet, because ours is another. The second handle isn't on a real one. */
const LEFT_OUT =
  /Tablet|USB|Screw|Uptake|Water Tank|PCB Partition|Drain Path|Hanging|IEC|Relay|Grommet|Standoff|Hose|ASSY Handle/i;

/** Writes the machine's parts to `folder`, unless they're there already, and gives the file's name. */
export async function machineParts(folder: string): Promise<string> {
  const name = "de1xl.json";
  const file = join(folder, name);
  if (existsSync(file)) return name;
  console.log("Getting the model of the machine from Decent, and turning it into triangles…");
  const answer = await fetch(MODEL);
  if (!answer.ok) throw new Error(`Decent's website answered ${answer.status} for the model of the machine.`);
  const model = new Uint8Array(await answer.arrayBuffer());
  const hash = createHash("sha256").update(model).digest("hex");
  if (hash !== SHA256) throw new Error("Decent has a new model of the machine. Look at it, and change its hash here.");
  await writeFile(file, JSON.stringify(await partsIn(model)));
  return name;
}

async function partsIn(model: Uint8Array): Promise<Part[]> {
  const { ReadStepFile } = await openCascade();
  // Fine enough for the round parts to look round from as near as the camera comes.
  const { success, root, meshes } = ReadStepFile(model, {
    linearUnit: "centimeter",
    linearDeflectionType: "absolute_value",
    linearDeflection: 0.02,
    angularDeflection: 0.3,
  });
  if (!success) throw new Error("The model of the machine couldn't be read.");
  // The name that says what a part belongs to is on what it's in.
  const names = new Map<number, string>();
  const nameAll = (node: typeof root, above: string): void => {
    for (const mesh of node.meshes) names.set(mesh, `${above}/${node.name}`);
    for (const child of node.children) nameAll(child, `${above}/${node.name}`);
  };
  nameAll(root, "");
  return meshes.flatMap(({ attributes, color, index }, number) => {
    const name = names.get(number) ?? "";
    if (LEFT_OUT.test(name)) return [];
    const rounded = (values: readonly number[], digits: number) => values.map((value) => Number(value.toFixed(digits)));
    return [
      {
        number,
        name,
        isLight: (color?.[0] ?? 0) > 0.2,
        corners: rounded(attributes.position.array, 3),
        normals: rounded(attributes.normal?.array ?? [], 2),
        triangles: index.array,
      },
    ];
  });
}
