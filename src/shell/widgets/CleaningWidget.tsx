import { createMemo, onSettled } from "solid-js";
import { useCleaning } from "../../drink/cleaning.ts";
import { upkeepInWords, upkeepOf, type Upkeep } from "../../kitchen/upkeep.ts";
import { daysBetween } from "../../kitchen/days.ts";
import { useStation } from "../../station/context.ts";
import { Round } from "./Round.tsx";
import { UpkeepRing, type RingUpkeep } from "./UpkeepRing.tsx";

interface Said {
  readonly ring: RingUpkeep;
  readonly number: string | undefined;
  readonly line: string;
}

/** The most urgent of the cleanings that somebody wants to be reminded of, or else the last one. */
export function CleaningWidget(props: { readonly now: Date }) {
  const station = useStation();
  const cleaning = useCleaning();
  // Without a reminder, nobody has asked for the cleanings yet.
  onSettled(() => void (station.profiles.forCleaning ?? station.profiles.ask()));
  const said = createMemo((): Said => {
    const now = props.now.getTime();
    const jobs = cleaning.jobs ?? [];
    const [first] = upkeepOf(jobs, now);
    if (first) return withReminder(first);
    const last = jobs.reduce<(typeof jobs)[number] | undefined>(
      (best, job) => ((job.lastDone ?? 0) > (best?.lastDone ?? 0) ? job : best),
      undefined,
    );
    if (last?.lastDone === undefined) {
      const ring = { days: undefined, every: undefined, isDue: false, isLate: false };
      return { ring, number: undefined, line: "No cleaning yet" };
    }
    const days = daysBetween(last.lastDone, now);
    return {
      ring: { days, every: undefined, isDue: false, isLate: false },
      number: days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`,
      line: days === 0 ? `${last.name} done` : `since ${last.name}`,
    };
  });
  return (
    <Round number={said().number} lines={[said().line]}>
      <UpkeepRing upkeep={said().ring} />
    </Round>
  );
}
function withReminder(upkeep: Upkeep): Said {
  const [number, line] = upkeepInWords(upkeep);
  return { ring: upkeep, number, line };
}
