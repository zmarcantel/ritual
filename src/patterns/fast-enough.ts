// A browser doesn't say whether the graphics chip draws its canvas. Without it, a pattern would keep the processor busy all night. So this
// tries it, and what's too slow doesn't get patterns at all.

import { createContext, createSignal, useContext } from "solid-js";
import { MADE_UP } from "./made-up.ts";
import { HEIGHT } from "./pattern.ts";
import { MOST_SHOTS, PATTERNS } from "./patterns.ts";

/** For one frame, in ms, of the 62 that there are. With the chip it's 1 to 2, and without it 7 on a fast computer. */
export const LIMIT_MS = 5;
const ROUNDS = 3;
const FRAMES = 6;
/** Beyond this, another round won't help, and would only keep the tablet from answering. */
const HOPELESS_MS = 4 * LIMIT_MS;
const KEY = "ritual.frame-ms";

/** How long one frame of the slowest pattern takes here, in ms. */
export type Measure = () => number;

export function measureFrame(): number {
  const element = document.createElement("canvas");
  element.width = Math.round(innerWidth * devicePixelRatio);
  element.height = Math.round(innerHeight * devicePixelRatio);
  const canvas = element.getContext("2d", { alpha: false });
  if (!canvas) return Infinity;
  const scale = element.height / HEIGHT;
  const shots = Array.from({ length: MOST_SHOTS }, (_, index) => MADE_UP[index % MADE_UP.length]!);
  const draws = Object.values(PATTERNS).map((pattern) =>
    pattern.prepare(shots.slice(-pattern.shots), (color) => color),
  );
  canvas.setTransform(scale, 0, 0, scale, 0, 0);
  const timed = (count: number, draw: (typeof draws)[number]) => {
    const start = performance.now();
    for (let index = 0; index < count; index++) {
      draw({ canvas, width: element.width / scale, hairline: 1 / scale, seconds: 1000 + index * 40 });
    }
    // Drawing only queues the work. Reading a pixel waits for it.
    canvas.getImageData(0, 0, 1, 1);
    return (performance.now() - start) / count;
  };
  return Math.max(
    ...draws.map((draw) => {
      // The first one also gets everything ready, so it's no measure of a night.
      const first = timed(1, draw);
      if (first > 10 * HOPELESS_MS) return first;
      let best = Infinity;
      for (let round = 0; round < ROUNDS; round++) {
        best = Math.min(best, timed(FRAMES, draw));
        if (best > HOPELESS_MS) break;
      }
      return best;
    }),
  );
}

/** For this tablet and its browser, so it's kept here and not in Decaid. An update of the browser may change it. */
export function createFastEnough(measure: Measure = measureFrame) {
  const browser = navigator.userAgent;
  const [isFast, setIsFast] = createSignal<boolean>();
  let known: number | undefined;
  return {
    /** `undefined` until it was tried. */
    get isFast() {
      return isFast();
    },
    /** Takes a moment the first time, so it's for when somebody could see a pattern. */
    check(): void {
      known ??= read(browser) ?? keep(browser, measure());
      setIsFast(known <= LIMIT_MS);
    },
  };
}
export type FastEnough = ReturnType<typeof createFastEnough>;

/** There's one tablet, so every page asks the same one. Tests give their own. */
export const FastEnoughContext = createContext<FastEnough>(createFastEnough());
export const useFastEnough = (): FastEnough => useContext(FastEnoughContext);

function read(browser: string): number | undefined {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (typeof kept !== "object" || kept === null || !("browser" in kept) || !("ms" in kept)) return undefined;
    return kept.browser === browser && typeof kept.ms === "number" ? kept.ms : undefined;
  } catch {
    return undefined;
  }
}
function keep(browser: string, ms: number): number {
  try {
    localStorage.setItem(KEY, JSON.stringify({ browser, ms: Math.min(ms, 1_000) }));
  } catch {
    // Without storage, it's tried again next time.
  }
  return ms;
}
