const DAY_MS = 86_400_000;

/** Days begin at midnight. Never less than 0, also if a clock was wrong. */
export function daysBetween(at: number, now: number): number {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  // A day with a clock change is an hour longer or shorter.
  return Math.max(0, Math.round((midnight(now) - midnight(at)) / DAY_MS));
}
