import { createContext, createEffect, untrack, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { nextAt, nextWake, pastOnce, weekdayOf } from "../kitchen/wake-ups.ts";
import type { CommandResult } from "../station/command.ts";
import type { WakeTime, WakeUp, WakeUpId } from "../station/rest.ts";
import type { Station } from "../station/station.ts";
import { createMinutes } from "./clock.ts";

/** What somebody fills in. Without any days, it's for once, at the first such time. */
export type WakeUpForm = Pick<WakeTime, "at" | "days" | "staysOnFor">;
export interface ListedWakeUp extends WakeUp {
  /** If it's only for once. */
  readonly onceAt: Date | undefined;
}

export interface WakeUps {
  readonly all: readonly ListedWakeUp[] | undefined;
  /** When the machine wakes next. */
  readonly next: Date | undefined;
  /** It's on from then. Without an id it's a new one. */
  save(id: WakeUpId | undefined, form: WakeUpForm): Promise<CommandResult>;
  turn(id: WakeUpId, isOn: boolean): Promise<CommandResult>;
  remove(id: WakeUpId): Promise<CommandResult>;
}

/** Decaid's wake-up times, with those that are only for once, which Decaid doesn't have. */
export function createWakeUps(station: Station, kitchen: Pick<Kitchen, "once">): WakeUps {
  const now = createMinutes();
  const { rest } = station;
  const forget = (id: WakeUpId) => kitchen.once.change(({ all }) => ({ all: all.filter((each) => each.id !== id) }));
  const note = (id: WakeUpId, at: Date) =>
    kitchen.once.change(({ all }) => ({ all: [...all.filter((each) => each.id !== id), { id, at: at.getTime() }] }));
  const all = () =>
    rest.wakeUps?.map((wakeUp): ListedWakeUp => {
      const once = kitchen.once.now.all.find(({ id }) => id === wakeUp.id);
      return { ...wakeUp, onceAt: once && new Date(once.at) };
    });

  // Also those that have been while Ritual was closed.
  createEffect(
    () => {
      const { wakeUps } = rest;
      if (!wakeUps) return [];
      const past = pastOnce(kitchen.once.now, wakeUps, now());
      return past.map(({ id }) => ({ id, isThere: wakeUps.some((each) => each.id === id) }));
    },
    (past) => {
      for (const { id, isThere } of past) {
        if (isThere) void remove(id);
        else forget(id);
      }
    },
  );

  async function remove(id: WakeUpId): Promise<CommandResult> {
    const result = await rest.remove(id);
    if (result.type === "done") forget(id);
    return result;
  }
  /** What Decaid has to have for it, and when it is if it's for once. */
  function plan({ at, days }: Pick<WakeUpForm, "at" | "days">) {
    if (days.length > 0) return { days, onceAt: undefined };
    const date = new Date();
    const onceAt = nextAt(at, [1, 2, 3, 4, 5, 6, 7], date) ?? date;
    return { days: [weekdayOf(onceAt)], onceAt };
  }

  return {
    get all() {
      return all();
    },
    get next() {
      const time = now();
      // One for once that has been is still in Decaid for a while, for the same day a week later.
      const dates = (all() ?? []).flatMap(({ onceAt, ...wakeUp }) => {
        const date = onceAt && wakeUp.isOn ? onceAt : nextWake([wakeUp], time);
        return date && date > time ? [date] : [];
      });
      return dates.sort((a, b) => a.getTime() - b.getTime())[0];
    },
    async save(id, form) {
      const { days, onceAt } = plan(form);
      const time: WakeTime = { ...form, days, isOn: true };
      let saved = id;
      if (id) {
        const result = await rest.change(id, time);
        if (result.type !== "done") return result;
      } else {
        const added = await rest.add(time);
        if (added.type !== "added") return added;
        saved = added.id;
      }
      if (saved && onceAt) note(saved, onceAt);
      else if (saved) forget(saved);
      return { type: "done" };
    },
    async turn(id, isOn) {
      const wakeUp = untrack(() => all()?.find((each) => each.id === id));
      if (!isOn || !wakeUp?.onceAt) return rest.change(id, { isOn });
      // Its day may be over.
      const { days, onceAt } = plan({ at: wakeUp.at, days: [] });
      const result = await rest.change(id, { isOn, days });
      if (result.type === "done" && onceAt) note(id, onceAt);
      return result;
    },
    remove,
  };
}

export const WakeUpsContext = createContext<WakeUps>();
export const useWakeUps = (): WakeUps => useContext(WakeUpsContext);
