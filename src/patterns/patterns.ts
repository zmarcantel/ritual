import { BREATH } from "./breath.ts";
import type { Pattern } from "./pattern.ts";
import { SILK } from "./silk.ts";

export const PATTERN_NAMES = ["silk", "breath"] as const;
export type PatternName = (typeof PATTERN_NAMES)[number];
export const PATTERNS: Readonly<Record<PatternName, Pattern>> = { silk: SILK, breath: BREATH };
/** As many as any of them takes. */
export const MOST_SHOTS = Math.max(...Object.values(PATTERNS).map(({ shots }) => shots));
