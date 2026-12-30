/** The page is designed at this size, an iPad mini held sideways, and scaled to every other tablet. */
export const PAGE = { width: 1133, height: 744, widest: 1246 } as const;
/** A tablet is at least this tall when it's held sideways. A phone never is. */
const SMALLEST_TABLET = 500;

/** Which of Ritual's sets of screens fits. */
export type Fit =
  /** The complete app. `width` is the page's own, before it's scaled. */
  | { readonly type: "tablet"; readonly scale: number; readonly width: number }
  /** A phone, or a tablet held upright. Those get screens of their own. */
  | { readonly type: "companion" };

export interface ScreenSize {
  readonly width: number;
  readonly height: number;
}

export function fitTo(screen: ScreenSize): Fit {
  if (screen.height < SMALLEST_TABLET || screen.width <= screen.height) return { type: "companion" };
  // A screen that's narrower in shape than the page gets space above and below it instead.
  const scale = Math.min(screen.height / PAGE.height, screen.width / PAGE.width);
  return { type: "tablet", scale, width: Math.min(PAGE.widest, screen.width / scale) };
}

/** How much of the page a keyboard of this height covers, in px of the page. The space below the page goes first. */
export function coveredBy(keyboard: number, screen: ScreenSize): number {
  const fit = fitTo(screen);
  if (fit.type !== "tablet") return 0;
  const below = (screen.height - PAGE.height * fit.scale) / 2;
  return Math.max(0, (keyboard - below) / fit.scale);
}
