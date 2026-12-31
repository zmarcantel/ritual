// When a cleaning is due. It counts up, from the last one, so that people are prompted to do it early.

import type { Range } from "../components/range.ts";
import { daysBetween } from "./days.ts";

export interface Reminder {
  /** In days. */
  readonly every: number;
  /** Otherwise only one with detergent starts the count again. */
  readonly countsWaterOnly: boolean;
}
/** 0 is never. */
export const REMIND_EVERY: Range = { min: 0, max: 90, step: 1 };

/** How long it's been. `isDue` is from the day itself on, and `isLate` from the day after. */
export interface Upkeep {
  readonly name: string;
  /** `undefined` if Ritual never saw one that counts. */
  readonly days: number | undefined;
  readonly every: number;
  readonly isDue: boolean;
  readonly isLate: boolean;
}

export interface Cleaned {
  readonly name: string;
  readonly reminder: Reminder | undefined;
  /** The last one that counts for the reminder, in ms. */
  readonly countedFrom: number | undefined;
}

/** Those with a reminder, the most urgent first. */
export function upkeepOf(all: readonly Cleaned[], now: number): readonly Upkeep[] {
  return all
    .flatMap(({ name, reminder, countedFrom }): Upkeep[] => {
      if (!reminder) return [];
      const { every } = reminder;
      const days = countedFrom === undefined ? undefined : daysBetween(countedFrom, now);
      return [
        { name, every, days, isDue: days === undefined || days >= every, isLate: days !== undefined && days > every },
      ];
    })
    .sort((one, other) => shareOf(other) - shareOf(one));
}
const shareOf = ({ days, every }: Upkeep) => (days === undefined ? 1 : days / every);

/** A large word and a small line below it: "4 days", "of 7 since Forward Flush". */
export function upkeepInWords({ name, days, every, isDue, isLate }: Upkeep): readonly [string, string] {
  if (days === undefined) return ["Not yet", name];
  // With one every day, a count says nothing.
  if (every === 1 && days < 2) return [days === 0 ? "Done" : "Not yet", `${name} today`];
  if (days === 0) return ["Today", `${name} done`];
  const count = days === 1 ? "1 day" : `${days} days`;
  return [count, isLate ? `${name} overdue` : isDue ? `${name} today` : `of ${every} since ${name}`];
}
