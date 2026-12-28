import { createEffect, createMemo, onSettled } from "solid-js";
import { useStation } from "../station/context.ts";
import { MADE_UP } from "./made-up.ts";
import { HEIGHT, toGray } from "./pattern.ts";
import { MOST_SHOTS, PATTERNS, type PatternName } from "./patterns.ts";

/** It moves so slowly that more would only cost battery. */
export const FRAMES_A_SECOND = 16;

interface Props {
  readonly name: PatternName;
  /** In percent of its own pace. */
  readonly speed: number;
  readonly isGray: boolean;
}

/** One of the patterns, over all of its parent. It's empty until Decaid has sent the shots. */
export function PatternCanvas(props: Props) {
  const { curves } = useStation();
  let element!: HTMLCanvasElement;
  onSettled(() => void curves.ask(MOST_SHOTS));

  // Worked out again only for another pattern or other shots, and not for another speed.
  const draw = createMemo(() => {
    const { all } = curves;
    if (!all) return undefined;
    const pattern = PATTERNS[props.name];
    return pattern.prepare(
      (all.length > 0 ? all : MADE_UP).slice(-pattern.shots),
      props.isGray ? toGray : (color) => color,
    );
  });
  // It begins somewhere else each time. Everything in it follows from this.
  let seconds = (Date.now() / 1000) % 86_400;
  createEffect(
    () => ({ draw: draw(), speed: props.speed / 100 }),
    ({ draw: drawFrame, speed }) => {
      const canvas = element.getContext("2d", { alpha: false });
      if (!drawFrame || !canvas) return;
      let request = 0;
      let before = performance.now();
      const show = () => {
        const now = performance.now();
        // After a pause it goes on where it was.
        seconds += (Math.min(now - before, 1_000) / 1000) * speed;
        before = now;
        frame(element, canvas, (scaled) => drawFrame({ canvas, seconds, ...scaled }));
      };
      show();
      const timer = setInterval(() => {
        cancelAnimationFrame(request);
        request = requestAnimationFrame(show);
      }, 1000 / FRAMES_A_SECOND);
      return () => {
        clearInterval(timer);
        cancelAnimationFrame(request);
      };
    },
  );
  return <canvas ref={element} aria-hidden="true" />;
}

/** Empties the canvas and makes it as fine as the display, and `HEIGHT` high for whoever draws. */
export function frame(
  element: HTMLCanvasElement,
  canvas: CanvasRenderingContext2D,
  draw: (size: { readonly width: number; readonly hairline: number }) => void,
): void {
  const [width, height] = [element.clientWidth, element.clientHeight].map((side) =>
    Math.max(1, Math.round(side * devicePixelRatio)),
  ) as [number, number];
  // Setting either empties it and takes a moment, also when it's the same.
  if (element.width !== width) element.width = width;
  if (element.height !== height) element.height = height;
  const scale = height / HEIGHT;
  canvas.setTransform(1, 0, 0, 1, 0, 0);
  canvas.globalCompositeOperation = "source-over";
  canvas.globalAlpha = 1;
  canvas.fillStyle = "#000";
  canvas.fillRect(0, 0, width, height);
  canvas.setTransform(scale, 0, 0, scale, 0, 0);
  draw({ width: width / scale, hairline: 1 / scale });
}
