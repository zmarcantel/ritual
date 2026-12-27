/** What a value can be set to: from `min` to `max`, in steps. */
export interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** The nearest value that's allowed. */
export function within({ min, max, step }: Range, value: number): number {
  const stepped = Math.round((value - min) / step) * step + min;
  // 0.1 + 0.2 isn't quite 0.3 on a computer, and that would show.
  return Number(Math.min(max, Math.max(min, stepped)).toFixed(3));
}

/** Some steps up, or down. */
export function stepped(range: Range, value: number, steps: number): number {
  return within(range, value + steps * range.step);
}

/** How far along the range a value is, from 0 to 1. */
export function partOf({ min, max }: Range, value: number): number {
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

export function valueAt(range: Range, part: number): number {
  return within(range, range.min + part * (range.max - range.min));
}
