// Measuring how fast a milk heats up. The guide's page on calibrating a milk has the sum and the reasons.

import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import { within, type Range } from "../components/range.ts";
import { aboutDrink, allDrinks, settingsOf, steamedFor, withoutMilk, type DrinkKind } from "../kitchen/drinks.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { FROM_THE_FRIDGE, secondsPerGram, type Milk } from "../kitchen/milks.ts";
import { STEAM_TIMES } from "../kitchen/steaming.ts";
import type { CommandResult } from "../station/command.ts";
import type { SettingsChange } from "../station/machine.ts";
import type { Run } from "../station/runs.ts";
import type { Station } from "../station/station.ts";
import { PURGE } from "./milk.ts";
import { leastFor } from "../kitchen/steaming.ts";

export const HIGHEST_TEMPERATURES: Range = { min: 40, max: 85, step: 1 };
/** The thermometer decides when it stops. This is only for safety, in seconds. */
export const LONGEST = 120;
/** Less milk than this is too little to go by, in g. */
export const LEAST_MILK = 50;
/** Up to a pitcher's line, in g. */
export const POURED_AMOUNTS: Range = { min: LEAST_MILK, max: 400, step: 5 };

interface Amount {
  readonly grams: number;
  /** Without a scale, it's read from the pitcher's lines. */
  readonly by: "scale" | "lines";
}

export type CalibrationStep =
  | { readonly type: "pitcher" }
  | { readonly type: "milk" }
  | { readonly type: "ready"; readonly amount: Amount }
  | { readonly type: "steaming"; readonly amount: Amount; readonly run: Run }
  | { readonly type: "result"; readonly amount: Amount; readonly seconds: number };

/** A drink with this milk that's known, before and after. */
interface Outcome {
  readonly grams: number;
  readonly before: number;
  readonly after: number;
  /** The drinks that lose the time they had of their own, and what they get. */
  readonly replaced: readonly { readonly name: string; readonly before: number; readonly after: number }[];
}

export interface Calibrating {
  /** What's being calibrated. `undefined` when nothing is. */
  readonly milk: Milk | undefined;
  readonly step: CalibrationStep;
  begin(milk: string): void;
  /** Not while it steams, because then there's something to stop. */
  close(): void;
  startAgain(): void;
  zero(): Promise<CommandResult>;
  /** Now it can be steamed. */
  measured(amount: Amount): void;
  /** Of the milk before steaming, and the highest that it got to, in °C. */
  readonly start: number;
  changeStart(temperature: number): void;
  /** Whether this milk usually starts like that. Then its drinks go by it too. */
  readonly isUsualStart: boolean;
  changeIsUsualStart(isUsual: boolean): void;
  readonly highest: number;
  changeHighest(temperature: number): void;
  readonly outcome: Outcome | undefined;
  save(alsoOthers: boolean): void;
  /** What the next tap on Steam should make. */
  readonly settings: SettingsChange;
}

export function createCalibrating(station: Station, kitchen: Kitchen): Calibrating {
  const { milks, drinks, steamOptions } = kitchen;
  const [id, setId] = createSignal<string>();
  const [step, setStep] = createSignal<CalibrationStep>({ type: "pitcher" });
  const [start, setStart] = createSignal(FROM_THE_FRIDGE);
  const [isUsualStart, setIsUsualStart] = createSignal(true);
  const [highest, setHighest] = createSignal(60);
  const milk = createMemo(() => milks.now.all.find((each) => each.id === id()));
  /** Steam up to this run was before the milk was ready. */
  let runsBefore = 0;

  createEffect(
    () => (id() === undefined ? undefined : station.runs.latest),
    (run) => {
      const now = untrack(step);
      if (run?.what !== "steam" || run.number <= runsBefore || !("amount" in now) || now.type === "result") return;
      const { amount } = now;
      if (run.phase !== "over") return void setStep({ type: "steaming", amount, run });
      runsBefore = run.number;
      setStep(run.seconds <= PURGE ? { type: "ready", amount } : { type: "result", amount, seconds: run.seconds });
    },
  );

  const pace = createMemo(() => {
    const now = step();
    return now.type === "result" ? now.seconds / (now.amount.grams * Math.max(1, highest() - start())) : undefined;
  });
  const outcome = createMemo((): Outcome | undefined => {
    const now = milk();
    const next = pace();
    if (!now || next === undefined) return undefined;
    const all = drinks.now;
    const { chosen } = all;
    const example: DrinkKind = aboutDrink(all, chosen).adds === "milk" ? chosen : "flatWhite";
    const seconds = (rate: number, grams: number) => within(STEAM_TIMES, rate * grams);
    const after = secondsPerGram({ ...now, pace: next, start: isUsualStart() ? start() : now.start });
    const amount = (kind: DrinkKind) => steamedFor(settingsOf(all, kind), leastFor(steamOptions.now, now.density));
    const own = (kind: DrinkKind) => settingsOf(all, kind).ownTimes[now.id];
    return {
      grams: amount(example),
      before: seconds(own(example) ?? secondsPerGram(now), amount(example)),
      after: seconds(after, amount(example)),
      replaced: allDrinks(all).flatMap((kind) => {
        const rate = own(kind);
        if (rate === undefined) return [];
        const grams = amount(kind);
        return [{ name: aboutDrink(all, kind).name, before: seconds(rate, grams), after: seconds(after, grams) }];
      }),
    };
  });

  function startAgain(): void {
    setStep({ type: "pitcher" });
    setHighest(untrack(milk)?.target ?? 60);
  }
  function close(): void {
    if (untrack(step).type !== "steaming") setId(undefined);
  }

  return {
    get milk() {
      return milk();
    },
    get step() {
      return step();
    },
    begin(next) {
      setId(next);
      setStep({ type: "pitcher" });
      const chosen = untrack(() => milks.now.all.find((each) => each.id === next));
      setStart(chosen?.start ?? FROM_THE_FRIDGE);
      setIsUsualStart(true);
      setHighest(chosen?.target ?? 60);
    },
    close,
    startAgain,
    async zero() {
      const result = (await station.scale?.tare()) ?? { type: "unreachable" };
      if (result.type === "done") setStep({ type: "milk" });
      return result;
    },
    measured(amount) {
      runsBefore = untrack(() => station.runs.latest?.number ?? 0);
      setStep({ type: "ready", amount });
    },
    get start() {
      return start();
    },
    changeStart: (temperature) => setStart(temperature),
    get isUsualStart() {
      return isUsualStart();
    },
    changeIsUsualStart: (isUsual) => setIsUsualStart(isUsual),
    get highest() {
      return highest();
    },
    changeHighest: (temperature) => setHighest(temperature),
    get outcome() {
      return outcome();
    },
    save(alsoOthers) {
      const measured = untrack(milk);
      const next = untrack(pace);
      if (!measured || next === undefined) return;
      const { flow, temperature } = measured;
      const usual = untrack(isUsualStart) ? untrack(start) : measured.start;
      milks.change((now) => ({
        ...now,
        all: now.all.map((each) => {
          if (each.id === measured.id)
            return { ...each, pace: next, start: usual, calibratedAt: { flow, temperature }, stops: [] };
          return alsoOthers && !each.calibratedAt ? { ...each, pace: next } : each;
        }),
      }));
      drinks.change((now) => withoutMilk(now, measured.id));
      setId(undefined);
    },
    get settings() {
      const now = milk();
      if (!now) return {};
      return { steam: { flow: now.flow, temperature: now.temperature, seconds: LONGEST } };
    },
  };
}

export const CalibratingContext = createContext<Calibrating>();
export const useCalibrating = (): Calibrating => useContext(CalibratingContext);
