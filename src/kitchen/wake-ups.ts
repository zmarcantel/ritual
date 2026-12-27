import { type Weekday, type WakeTime, type WakeUp, type WakeUpId, WEEKDAYS } from "../station/rest.ts";
import { readList, type Parts } from "./kept.ts";

/** One that's only for once. Decaid can only repeat, so Ritual has to take it away afterward. */
export interface Once {
  readonly id: WakeUpId;
  /** When it's for, in ms. */
  readonly at: number;
}
export interface OnceNotes {
  readonly all: readonly Once[];
}
export const NO_ONCE: OnceNotes = { all: [] };
export const readOnce = (kept: Parts): OnceNotes => ({
  all:
    readList(kept.all, ({ id, at }) =>
      typeof id === "string" && typeof at === "number" ? { id: id as WakeUpId, at } : undefined,
    ) ?? [],
});

export const weekdayOf = (date: Date): Weekday => (date.getDay() || 7) as Weekday;

/** That time on the first of these days that isn't over. It has to be a real minute away: Decaid only looks twice in each. */
export function nextAt(at: number, days: readonly Weekday[], now: Date): Date | undefined {
  for (let ahead = 0; ahead <= 7; ahead++) {
    // By the calendar, because a day with a clock change is an hour longer or shorter.
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead, Math.floor(at / 60), at % 60);
    if (date > now && days.includes(weekdayOf(date))) return date;
  }
  return undefined;
}

/** When the machine wakes next, or `undefined` if it doesn't. */
export function nextWake(wakeUps: readonly WakeTime[], now: Date): Date | undefined {
  const dates = wakeUps.filter(({ isOn }) => isOn).flatMap(({ at, days }) => nextAt(at, days, now) ?? []);
  return dates.sort((a, b) => a.getTime() - b.getTime())[0];
}

/** Decaid looks for what's due every half minute, so it's surely done by then. */
const DONE_AFTER_MS = 2 * 60_000;

/** Those that have been, also if Decaid no longer has them. While one still keeps the machine on, it has to stay. */
export function pastOnce({ all }: OnceNotes, wakeUps: readonly WakeUp[], now: Date): readonly Once[] {
  return all.filter(({ id, at }) => {
    const wakeUp = wakeUps.find((each) => each.id === id);
    // One that was turned off can be turned on again.
    if (wakeUp && !wakeUp.isOn) return false;
    return now.getTime() > at + Math.max(DONE_AFTER_MS, (wakeUp?.staysOnFor ?? 0) * 60_000);
  });
}

const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const shortDay = (day: Weekday): string => SHORT[day - 1]!;
export const longDay = (day: Weekday): string => LONG[day - 1]!;

/** "Every day", "Monday to Friday", "Weekend", or "Mon, Wed, Fri". */
export function daysInWords(days: readonly Weekday[]): string {
  const all = WEEKDAYS.filter((day) => days.includes(day));
  const [first] = all;
  if (all.length === 7) return "Every day";
  if (all.join() === "1,2,3,4,5") return "Monday to Friday";
  if (all.join() === "6,7") return "Weekend";
  return all.length === 1 && first ? `Every ${longDay(first)}` : all.map(shortDay).join(", ");
}

/** "today", "tomorrow", or "on Monday". */
export function dayInWords(date: Date, now: Date): string {
  const isOn = (ahead: number) =>
    date.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead).toDateString();
  if (isOn(0)) return "today";
  return isOn(1) ? "tomorrow" : `on ${longDay(weekdayOf(date))}`;
}

/** "45min", "1h", or "1h 30min". */
export function durationInWords(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [...(hours > 0 ? [`${hours}h`] : []), ...(rest > 0 || hours === 0 ? [`${rest}min`] : [])].join(" ");
}
