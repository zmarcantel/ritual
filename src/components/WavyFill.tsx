import { createEffect, For, onCleanup, untrack, type ParentProps } from "solid-js";
import { isStill } from "../theme/motion.ts";
import type { Waves } from "./waves.ts";
import styles from "./WavyFill.module.css";

interface Props extends ParentProps {
  /** Of all of it, in px. */
  readonly width: number;
  readonly height: number;
  /** How far it's filled, in px from the left. */
  readonly to: number;
  readonly waves: Waves;
  /** How fast it fills for the waves to be at their highest, in px/s. */
  readonly fastest: number;
  /** What's written on it. Each strip has a copy, so it's a function. */
  readonly words?: (() => ParentProps["children"]) | undefined;
}

const STRIP = 12;
/** How much further left the color starts, so that a wave never shows its other end. */
const TUCK = 60;
/** In seconds. A wave is worked out in steps of the same size, or it would look different on a slow tablet. */
const STEP = 1 / 120;
/** After a tab was in the background, it doesn't catch up on everything. */
const LONGEST_FRAME = 0.1;
/** Of the spring that the edge follows a new reading with. */
const PULL = 81;
const BRAKE = 18;

/**
 * A fill with an edge that moves like a liquid. The edge is made of low strips, each moved and slanted to meet the next, because an old
 * tablet can do that without drawing anything again.
 */
export function WavyFill(props: Props) {
  const colors: HTMLElement[] = [];
  const texts: HTMLElement[] = [];
  const height = untrack(() => props.height);
  const tops = Array.from({ length: Math.ceil(height / STRIP) }, (_, index) => index * STRIP);
  let x = untrack(() => props.to);
  let speed = 0;
  /** The speed of the pour, evened out over a few readings. */
  let pace = 0;
  let request: number | undefined;

  function draw(isAtRest: boolean): void {
    const width = untrack(() => props.width);
    const waves = untrack(() => props.waves);
    // Near an end there's less room to swing.
    const room = isAtRest ? 0 : Math.max(0, Math.min(1, x / 24, (width - x) / 16));
    const edge = (y: number) => (x >= width ? width + 2 : x + room * waves.at(y));
    for (const [index, top] of tops.entries()) {
      const at = edge(top);
      const slant = (edge(top + STRIP) - at) / STRIP;
      const color = colors[index];
      const text = texts[index];
      if (color) color.style.transform = `matrix(1, 0, ${slant.toFixed(4)}, 1, ${at.toFixed(2)}, 0)`;
      // The other way around, so that the words stay where they are.
      if (text) text.style.transform = `matrix(1, 0, ${(-slant).toFixed(4)}, 1, ${(-at).toFixed(2)}, 0)`;
    }
  }

  function advance(to: number, waves: Waves, fastest: number): void {
    speed += (PULL * (to - x) - BRAKE * speed) * STEP;
    x += speed * STEP;
    if (Math.abs(to - x) < 0.4 && Math.abs(speed) < 6) {
      x = to;
      speed = 0;
    }
    pace += (Math.max(0, speed) - pace) * (1 - Math.exp(-STEP / 0.25));
    waves.step(STEP, Math.min(1, pace / fastest));
  }

  function wake(): void {
    if (request !== undefined) return;
    let last: number | undefined;
    let left = 0;
    const show = (now: number) => {
      left += Math.min(LONGEST_FRAME, (now - (last ?? now)) / 1000);
      last = now;
      const { to, waves, fastest } = untrack(() => ({ to: props.to, waves: props.waves, fastest: props.fastest }));
      for (; left >= STEP; left -= STEP) advance(to, waves, fastest);
      const isAtRest = x === to && waves.isCalm;
      draw(isAtRest);
      // Nothing runs while nothing moves.
      request = isAtRest ? undefined : requestAnimationFrame(show);
    };
    request = requestAnimationFrame(show);
  }

  createEffect(
    () => props.to,
    (to) => {
      if (!isStill()) return wake();
      x = to;
      draw(true);
    },
  );
  onCleanup(() => request !== undefined && cancelAnimationFrame(request));

  return (
    <For each={tops}>
      {(top, index) => (
        <div class={styles.strip} style={{ top: `${top}px`, height: `${STRIP + 0.5}px` }}>
          <div
            class={styles.color}
            ref={(element) => (colors[index()] = element)}
            style={{ left: `-${props.width + TUCK}px`, width: `${props.width + TUCK}px` }}
          >
            <div
              class={styles.text}
              ref={(element) => (texts[index()] = element)}
              style={{ left: `${props.width + TUCK}px`, width: `${props.width}px` }}
            >
              <div class={styles.whole} style={{ top: `-${top}px`, height: `${props.height}px` }}>
                {props.words?.()}
              </div>
            </div>
          </div>
        </div>
      )}
    </For>
  );
}
