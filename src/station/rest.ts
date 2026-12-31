import { createSignal } from "solid-js";
import type { Transport } from "../decaid/transport.ts";
import { toAdded, type Added } from "./added.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { numberOf } from "./number-of.ts";
import type { MachineState } from "./machine-state.ts";
import { createQuestion } from "./question.ts";

declare const isWakeUpId: unique symbol;
export type WakeUpId = string & { readonly [isWakeUpId]: true };

/** Monday is 1, and Sunday 7, as Decaid counts them. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export interface WakeTime {
  /** In minutes since midnight, by the tablet's clock. */
  readonly at: number;
  /** From Monday on. Never empty. */
  readonly days: readonly Weekday[];
  readonly isOn: boolean;
  /** For how many minutes the machine doesn't go to sleep by itself. `undefined` for no longer than it usually does. */
  readonly staysOnFor: number | undefined;
}
/** When Decaid wakes the machine. Decaid has to be running for that, and other skins see the same ones. */
export interface WakeUp extends WakeTime {
  readonly id: WakeUpId;
}

/** When Decaid will put the machine to sleep, if nobody does anything until then. */
export interface Sleeps {
  /** In ms, by the tablet's clock. */
  readonly at: number;
  /** Decaid counts from the start again once the machine has water, although nobody touched anything. */
  readonly isAfterFilling: boolean;
}

/** When the machine goes to sleep by itself, and when it wakes. */
export interface Rest {
  /** The earliest in the day first. `undefined` until Decaid has answered. */
  readonly wakeUps: readonly WakeUp[] | undefined;
  /** After how many minutes that nobody uses it. 0 is never. */
  readonly sleepsAfter: number | undefined;
  /** `undefined` while it sleeps or makes something, and if it never sleeps by itself. */
  readonly sleeps: Sleeps | undefined;
  add(time: WakeTime): Promise<Added<WakeUpId>>;
  change(id: WakeUpId, change: Partial<WakeTime>): Promise<CommandResult>;
  remove(id: WakeUpId): Promise<CommandResult>;
  sleepAfter(minutes: number): Promise<CommandResult>;
  /** Somebody is there, so it starts counting again. Decaid can't tell that from what's touched in a skin. */
  touched(): void;
}

/** Decaid hears of touches this often at most. It counts in minutes. */
export const TELL_EVERY_MS = 30_000;

interface Known {
  readonly wakeUps: readonly WakeUp[];
  readonly sleepsAfter: number | undefined;
}

interface Heard {
  ask(): Promise<void>;
  forget(): void;
  onState(state: MachineState): void;
  onGone(): void;
}

export function createRest(transport: Transport): Rest & Heard {
  const [known, setKnown] = createSignal<Known | undefined>(undefined, {
    // So that asking again doesn't redraw anything when nothing changed.
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const question = createQuestion(() => askRest(transport), setKnown);
  let lastTold: number | undefined;
  // Decaid doesn't say when that is, and asking it counts as somebody being there. So this follows its rules, from `presence_controller.dart`.
  // A touch in another skin isn't seen here, and then it's really later.
  const [countsFrom, setCountsFrom] = createSignal<Sleeps>();
  let was: MachineState["type"] | undefined;
  const count = (isAfterFilling: boolean) => setCountsFrom({ at: Date.now(), isAfterFilling });
  /** What changed is only on screen once Decaid says so. */
  async function thenAsk<T>(command: Promise<T>): Promise<T> {
    const result = await command;
    await question.ask();
    return result;
  }
  const done = (problem: CommandResult | undefined): CommandResult => problem ?? { type: "done" };

  return {
    get wakeUps() {
      return known()?.wakeUps;
    },
    get sleepsAfter() {
      return known()?.sleepsAfter;
    },
    get sleeps() {
      const from = countsFrom();
      const { sleepsAfter, wakeUps } = known() ?? {};
      if (!from || !sleepsAfter || !wakeUps) return undefined;
      return { ...from, at: sleepsAt(from.at, sleepsAfter, wakeUps) };
    },
    onState({ type }) {
      if (type === was) return;
      const before = was;
      was = type;
      if (type === "ready" || type === "heating") {
        // For Decaid, both are idle.
        if (before !== "ready" && before !== "heating") count(before === "needsWater");
      } else if (type !== "needsWater") setCountsFrom(undefined);
    },
    onGone() {
      was = undefined;
      setCountsFrom(undefined);
    },
    ask: () => question.ask(),
    forget() {
      question.giveUp();
      lastTold = undefined;
    },
    add: (time) =>
      thenAsk(
        transport
          .request("POST /api/v1/presence/schedules", { body: toRaw(time) })
          .then((answer) => toAdded<WakeUpId>(answer)),
      ),
    change: (id, change) =>
      thenAsk(
        transport
          .request("PUT /api/v1/presence/schedules/{id}", { params: { id }, body: toRaw(change) })
          .then((answer) => done(whyNot(answer))),
      ),
    remove: (id) =>
      thenAsk(
        transport
          .request("DELETE /api/v1/presence/schedules/{id}", { params: { id } })
          .then((answer) => done(whyNot(answer))),
      ),
    sleepAfter: (minutes) =>
      thenAsk(
        transport
          // Without the first, it never sleeps by itself, whatever the second says.
          .request("POST /api/v1/presence/settings", {
            body: { userPresenceEnabled: true, sleepTimeoutMinutes: minutes },
          })
          .then((answer) => done(whyNot(answer))),
      ),
    touched() {
      const now = performance.now();
      if (lastTold !== undefined && now - lastTold < TELL_EVERY_MS) return;
      lastTold = now;
      void transport.request("POST /api/v1/machine/heartbeat");
      if (was === "ready" || was === "heating" || was === "needsWater") count(false);
    },
  };
}

const MINUTE = 60_000;
/** While a wake-up keeps the machine on, Decaid starts to count again each time that it's over. */
export function sleepsAt(from: number, after: number, wakeUps: readonly WakeTime[]): number {
  let at = from + after * MINUTE;
  while (wakeUps.some((each) => keepsOn(each, at))) at += after * MINUTE;
  return at;
}
function keepsOn({ at, days, isOn, staysOnFor }: WakeTime, now: number): boolean {
  if (!isOn || !staysOnFor) return false;
  const time = new Date(now);
  // One from yesterday can go on past midnight.
  return [0, 1].some((ago) => {
    const start = new Date(time.getFullYear(), time.getMonth(), time.getDate() - ago, Math.floor(at / 60), at % 60);
    const day = (start.getDay() || 7) as Weekday;
    return days.includes(day) && now >= start.getTime() && now < start.getTime() + staysOnFor * MINUTE;
  });
}

async function askRest(transport: Transport): Promise<Known | undefined> {
  const answer = await transport.request("GET /api/v1/presence/settings");
  if (answer.type !== "ok" || !answer.body) return undefined;
  const { schedules, sleepTimeoutMinutes, userPresenceEnabled }: Partial<Record<string, unknown>> = answer.body;
  const wakeUps = (Array.isArray(schedules) ? schedules : []).flatMap((each: unknown) => toWakeUp(each) ?? []);
  return {
    wakeUps: wakeUps.sort((a, b) => a.at - b.at),
    sleepsAfter: userPresenceEnabled === false ? 0 : numberOf(sleepTimeoutMinutes),
  };
}

function toWakeUp(raw: unknown): WakeUp | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { id, time, daysOfWeek, enabled, keepAwakeFor } = raw as Partial<Record<string, unknown>>;
  const [, hours, minutes] = (typeof time === "string" && /^(\d{1,2}):(\d{2})/.exec(time)) || [];
  if (typeof id !== "string" || hours === undefined || minutes === undefined) return undefined;
  const days = Array.isArray(daysOfWeek) ? WEEKDAYS.filter((day) => daysOfWeek.includes(day)) : [];
  return {
    id: id as WakeUpId,
    at: Number(hours) * 60 + Number(minutes),
    // For Decaid, none is every day.
    days: days.length === 0 ? WEEKDAYS : days,
    isOn: enabled !== false,
    staysOnFor: numberOf(keepAwakeFor) || undefined,
  };
}

/** Only what's in it, because Decaid leaves the rest as it was. */
function toRaw(time: Partial<WakeTime>) {
  const two = (part: number) => String(part).padStart(2, "0");
  return {
    ...(time.at === undefined ? {} : { time: `${two(Math.floor(time.at / 60))}:${two(time.at % 60)}` }),
    ...(time.days === undefined ? {} : { daysOfWeek: [...time.days] }),
    ...(time.isOn === undefined ? {} : { enabled: time.isOn }),
    ...("staysOnFor" in time ? { keepAwakeFor: time.staysOnFor ?? null } : {}),
  };
}
