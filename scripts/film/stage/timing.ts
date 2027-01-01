// When each scene is, and how far something is at a time.

import { FPS, type Frame, type Scene } from "../story.ts";

export const between = (from: number, to: number, part: number) => from + (to - from) * part;
const within = (part: number) => Math.max(0, Math.min(1, part));
/** Starts and stops gently. */
export const gentle = (part: number) => {
  const x = within(part);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** There and back again. */
export const hop = (part: number) => Math.sin(Math.PI * part);

export class Timing {
  readonly #scenes = new Map<Scene, { start: number; end: number }>();

  constructor(frames: readonly Frame[]) {
    for (const [index, { scene }] of frames.entries()) {
      const known = this.#scenes.get(scene) ?? { start: index / FPS, end: 0 };
      known.end = (index + 1) / FPS;
      this.#scenes.set(scene, known);
    }
  }

  of(scene: Scene): { readonly start: number; readonly end: number } {
    const found = this.#scenes.get(scene);
    if (!found) throw new Error(`Nobody filmed "${scene}".`);
    return found;
  }
  /** Below 0 before the scene, and above 1 after it. */
  part(scene: Scene, time: number): number {
    const { start, end } = this.of(scene);
    return (time - start) / (end - start);
  }
  /** From 0 to 1 while a part of the scene goes by, and still 1 after it. */
  done(scene: Scene, time: number, from = 0, to = 1): number {
    return gentle((this.part(scene, time) - from) / (to - from));
  }
  isPast(scene: Scene, time: number): boolean {
    return time >= this.of(scene).end;
  }
}
