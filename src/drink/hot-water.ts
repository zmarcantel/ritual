import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { chosenMug, pourFor } from "../kitchen/mugs.ts";
import { canSteep, chosenTea, type Tea } from "../kitchen/teas.ts";
import { grams, milliliters, volumeOfWeight, WATER, type Milliliters } from "../kitchen/units.ts";
import { MOST_HOT_WATER_ML, type SettingsChange } from "../station/machine.ts";
import type { Run } from "../station/runs.ts";
import type { Station } from "../station/station.ts";
import { createAdjusted, type Adjusted } from "./adjusted.ts";
import type { Steeping } from "./steeping.ts";

/** Milk needs an ounce. */
const ROOM_ML = 30;
/** From here on it's a full mug, because no pour is exact. */
const FULL = 0.9;
/** Less than this is a drip, and not a mug that somebody began. */
const DRIP_ML = 5;

/** The amount stops hot water. This is only for when that fails, in seconds. */
export const limitFor = (volume: number, flow: number): number => Math.ceil((volume / flow) * 1.5) + 10;

/** How much water came out. The scale knows better than the machine. */
export const waterIn = ({ weight, volume }: Run, hasScale: boolean): Milliliters =>
  hasScale && weight !== undefined ? volumeOfWeight(grams(weight), WATER) : milliliters(volume);

/** The mug that's being filled on the Hot Water tab. */
export interface HotWater {
  /** The tea that's chosen, with what somebody turned. */
  readonly tea: Adjusted<Tea>;
  /** How much goes in this mug. */
  readonly amount: Milliliters;
  /** The mug's own amount, if this one is different. */
  readonly was: Milliliters | undefined;
  changeAmount(ml: Milliliters | undefined): void;
  readonly hasRoomForMilk: boolean;
  leaveRoom(leaves: boolean): void;
  /** What should be in it at the end, and what's in it now. */
  readonly full: Milliliters;
  readonly poured: Milliliters;
  /** Something is in it, but not all, and nothing is running. */
  readonly isPartlyPoured: boolean;
  /** The machine can't pour a large mug at once. */
  readonly pours: number;
  /** The one that's running now. */
  readonly run: Run | undefined;
  /** What the next tap should make. */
  readonly settings: SettingsChange;
  /** What's in it is enough, so it starts to steep. */
  finish(): void;
  /** Forgets what's in it. */
  startOver(): void;
}

/** `isForDrink` is while a drink waits for its water. Then a pour is that drink's. */
export function createHotWater(
  station: Station,
  kitchen: Kitchen,
  steeping: Steeping,
  isForDrink: () => boolean = () => false,
): HotWater {
  const tea = createAdjusted(
    () => chosenTea(kitchen.teas.now),
    (part) =>
      kitchen.teas.change((now) => {
        const { id } = chosenTea(now);
        return { ...now, all: now.all.map((each) => (each.id === id ? { ...each, ...part } : each)) };
      }),
    ({ id }) => id,
  );
  const [changed, setChanged] = createSignal<Milliliters>();
  const [hasRoom, setHasRoom] = createSignal(false);
  /** What was poured in this mug by runs up to this one. Kept beside its signal, because Solid applies a change a moment later. */
  let counted = { upTo: 0, ml: 0 };
  const [before, setBefore] = createSignal(counted);
  const count = (next: typeof counted) => setBefore((counted = next));

  /** The last pour that was a drink's. */
  const [notMine, setNotMine] = createSignal<number>();
  const own = createMemo(() => pourFor(chosenMug(kitchen.mugs.now), kitchen.preferences.now.units.water));
  const amount = () => changed() ?? own();
  const full = createMemo(() => milliliters(amount() - (hasRoom() ? ROOM_ML : 0)));
  const latest = createMemo(() => {
    const run = station.runs.latest;
    if (run?.what !== "hotWater" || run.number === notMine()) return undefined;
    return run.phase !== "over" && isForDrink() ? undefined : run;
  });
  // The drink may be done as soon as it stops, so this has to be remembered.
  createEffect(
    () => {
      const run = station.runs.latest;
      return run && run.phase !== "over" && isForDrink() ? run.number : undefined;
    },
    (number) => {
      if (number !== undefined) setNotMine(number);
    },
  );
  /** If the scale goes away meanwhile, its last weight is too old. */
  const amountOf = (run: Run) => waterIn(run, station.scale !== undefined);
  const poured = createMemo(() => {
    const run = latest();
    return milliliters(before().ml + (run && run.number > before().upTo ? Math.max(0, amountOf(run)) : 0));
  });
  const run = createMemo(() => (latest()?.phase === "over" ? undefined : latest()));
  const isPartlyPoured = createMemo(() => !run() && poured() > DRIP_ML && poured() < full() * FULL);
  const left = () => Math.max(0, full() - before().ml);
  const pours = createMemo(() => Math.max(1, Math.ceil(left() / MOST_HOT_WATER_ML)));

  function startOver(): void {
    count({ upTo: untrack(() => station.runs.latest?.number ?? 0), ml: 0 });
  }
  function finish(): void {
    const { now } = untrack(() => ({ now: tea.now }));
    if (canSteep(now) && now.steeps > 0) steeping.start(now.name, now.steeps);
    setChanged(undefined);
    startOver();
  }

  createEffect(
    () => {
      const over = latest();
      return over?.phase === "over"
        ? { number: over.number, ml: poured(), isFull: poured() >= full() * FULL }
        : undefined;
    },
    (over) => {
      if (!over || over.number <= counted.upTo) return;
      if (over.isFull) finish();
      else count({ upTo: over.number, ml: over.ml > DRIP_ML ? over.ml : 0 });
    },
  );

  return {
    tea,
    get amount() {
      return amount();
    },
    get was() {
      return changed() === undefined ? undefined : own();
    },
    changeAmount: (ml) => void setChanged(ml),
    get hasRoomForMilk() {
      return hasRoom();
    },
    leaveRoom: (leaves) => void setHasRoom(leaves),
    get full() {
      return full();
    },
    get poured() {
      return poured();
    },
    get isPartlyPoured() {
      return isPartlyPoured();
    },
    get pours() {
      return pours();
    },
    get run() {
      return run();
    },
    get settings() {
      const { temperature, flow } = tea.now;
      const volume = Math.round(left() / pours());
      return { hotWater: { temperature, flow, volume, seconds: limitFor(volume, flow) } };
    },
    finish,
    startOver,
  };
}

/** Tea, from the mug to when it's ready. It goes on behind every tab. */
export interface TeaTime {
  readonly hotWater: HotWater;
  readonly steeping: Steeping;
}
export const TeaContext = createContext<TeaTime>();
export const useTea = (): TeaTime => useContext(TeaContext);
