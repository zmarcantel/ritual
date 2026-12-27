import { createSignal, onSettled } from "solid-js";

const is12Hour = () => new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === true;

/** The time of day, as people here write it: 7:42, or 19:42. It has no AM or PM, because that takes space and nobody needs it. */
export function timeOfDay(now: Date): string {
  const hour = is12Hour() ? now.getHours() % 12 || 12 : now.getHours();
  return `${hour}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** A time that isn't now: 6:30 AM, or 6:30 where people count to 24. In minutes since midnight. */
export function timeOnClock(at: number): string {
  const time = timeOfDay(new Date(2000, 0, 1, Math.floor(at / 60), at % 60));
  if (!is12Hour()) return time;
  return `${time} ${at < 12 * 60 ? "AM" : "PM"}`;
}
export const minutesOf = (date: Date): number => date.getHours() * 60 + date.getMinutes();

/** Now, to the minute. */
export function createMinutes(): () => Date {
  const [now, setNow] = createSignal(new Date());
  onSettled(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const date = new Date();
      setNow(date);
      // Again as soon as the minute is over.
      timer = setTimeout(tick, 60_000 - (date.getTime() % 60_000));
    };
    tick();
    return () => clearTimeout(timer);
  });
  return now;
}

export function createClock(): () => string {
  const now = createMinutes();
  return () => timeOfDay(now());
}
