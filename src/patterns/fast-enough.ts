// A browser doesn't say whether the graphics chip draws its canvas. Without it, a pattern would keep the processor busy all night. So this
// tries it, and what's too slow doesn't get patterns at all.

import { createContext, createSignal, untrack, useContext } from "solid-js";
import { MADE_UP } from "./made-up.ts";
import { FRAMES_A_SECOND, HEIGHT } from "./pattern.ts";
import { MOST_SHOTS, PATTERNS } from "./patterns.ts";

/** For one frame, in ms, of the 62 that there are. More than this a whole night would keep a tablet warm. */
export const LIMIT_MS = 20;
/** A chip that has rested is slow at first, so it draws at a pattern's own pace for this long before it's timed. */
const WARM_UP_MS = 2_000;
const FRAMES = 12;
/** Not the name that an earlier way of measuring kept its number under, which was wrong. */
const KEY = "ritual.pattern-frame-ms";

/** How long one frame of the slowest pattern takes here, in ms. */
export type Measure = () => Promise<number>;

export async function measureFrame(): Promise<number> {
  const shots = Array.from({ length: MOST_SHOTS }, (_, index) => MADE_UP[index % MADE_UP.length]!);
  let slowest = 0;
  for (const pattern of Object.values(PATTERNS)) {
    // Each has a canvas of its own, because Chrome gives up on the graphics chip for one that was read twice.
    const element = document.createElement("canvas");
    element.width = Math.round(innerWidth * devicePixelRatio);
    element.height = Math.round(innerHeight * devicePixelRatio);
    const canvas = element.getContext("2d", { alpha: false });
    if (!canvas) return Infinity;
    const scale = element.height / HEIGHT;
    const draw = pattern.prepare(shots.slice(-pattern.shots), (color) => color);
    canvas.setTransform(scale, 0, 0, scale, 0, 0);
    let seconds = 1_000;
    const drawNext = () => {
      seconds += 1 / FRAMES_A_SECOND;
      draw({ canvas, width: element.width / scale, hairline: 1 / scale, seconds });
    };
    for (let passed = 0; passed < WARM_UP_MS; passed += 1_000 / FRAMES_A_SECOND) {
      drawNext();
      await new Promise((resolve) => setTimeout(resolve, 1_000 / FRAMES_A_SECOND));
    }
    const start = performance.now();
    for (let index = 0; index < FRAMES; index++) drawNext();
    // Drawing only queues the work. Reading a pixel waits for it.
    canvas.getImageData(0, 0, 1, 1);
    slowest = Math.max(slowest, (performance.now() - start) / FRAMES);
    // Or its memory would stay taken until the browser cleans up.
    element.width = 0;
  }
  return slowest;
}

/** For this tablet and its browser, so it's kept here and not in Decaid. An update of the browser may change it. */
export function createFastEnough(measure: Measure = measureFrame) {
  const browser = navigator.userAgent;
  const [isFast, setIsFast] = createSignal<boolean>();
  let isMeasuring = false;
  return {
    /** `undefined` until it was tried. */
    get isFast() {
      return isFast();
    },
    /** Takes a few seconds the first time, so it's for when somebody could see a pattern. */
    async check(): Promise<void> {
      if (isMeasuring || untrack(isFast) !== undefined) return;
      isMeasuring = true;
      setIsFast((read(browser) ?? keep(browser, await measure())) <= LIMIT_MS);
      isMeasuring = false;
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
