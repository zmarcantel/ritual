// What a profile aims for, as lines. It has no elements in it, so it can be tested by itself.

import type { PlannedStep } from "../station/profiles.ts";

type AimedStep = Omit<PlannedStep, "canEndEarly">;

/** One line for each. Where the other is in control, there's a gap. */
export type Curve = Readonly<Record<PlannedStep["controls"], string>>;

/** The usual shot stays below this, in bar and in ml/s. */
const USUAL = 10;

/** Every step takes as long as it may, so a real shot is often shorter. */
export function curveOf(steps: readonly AimedStep[], width: number, height: number): Curve {
  const total = steps.reduce((sum, { seconds }) => sum + seconds, 0) || 1;
  const highest = Math.max(USUAL, ...steps.map(({ target }) => target));
  const y = (target: number) => round(height - (target / highest) * height);
  const curve = { pressure: "", flow: "" };
  let elapsed = 0;
  let before: AimedStep | undefined;
  for (const step of steps) {
    const from = round((elapsed / total) * width);
    elapsed += step.seconds;
    const to = round((elapsed / total) * width);
    const isGoingOn = before?.controls === step.controls;
    if (!isGoingOn) curve[step.controls] += `M${from} ${y(step.target)}`;
    else if (!step.isGradual) curve[step.controls] += `V${y(step.target)}`;
    curve[step.controls] += step.isGradual && isGoingOn ? `L${to} ${y(step.target)}` : `H${to}`;
    before = step;
  }
  return curve;
}

const round = (value: number) => Number(value.toFixed(1));
