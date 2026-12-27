import { createSignal, onSettled } from "solid-js";

/** The time of day, as people here write it: 7:42, or 19:42. It has no AM or PM, because that takes space and nobody needs it. */
export function timeOfDay(now: Date): string {
  const is12Hour = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === true;
  const hour = is12Hour ? now.getHours() % 12 || 12 : now.getHours();
  return `${hour}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function createClock(): () => string {
  const [time, setTime] = createSignal(timeOfDay(new Date()));
  onSettled(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      setTime(timeOfDay(now));
      // Again as soon as the minute is over.
      timer = setTimeout(tick, 60_000 - (now.getTime() % 60_000));
    };
    tick();
    return () => clearTimeout(timer);
  });
  return time;
}
