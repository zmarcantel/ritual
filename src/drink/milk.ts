import { createEffect, createMemo, createSignal, untrack } from "solid-js";
import { within } from "../components/range.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { settingsOf, steamedFor, withDrink, type DrinkKind } from "../kitchen/drinks.ts";
import { isEstimate, paceOf, secondsPerGram, STOPS_KEPT, withMilk, type Milk } from "../kitchen/milks.ts";
import { asLeast, extraTime, leastFor, STEAM_TIMES, stopsAt, type SteamSettings } from "../kitchen/steaming.ts";
import { grams as inGrams, type Grams } from "../kitchen/units.ts";
import type { CommandResult } from "../station/command.ts";
import type { SettingsChange } from "../station/machine.ts";
import type { Station } from "../station/station.ts";
import type { Turned } from "./turned.ts";
import {
  afterZero,
  begin,
  createSteady,
  emptyScale,
  milkIn,
  underSpout,
  WAITING,
  weigh,
  weighAgain,
  type UnderSpout,
  type Weighing,
} from "./weighing.ts";

const LOOK_EVERY_MS = 100;
/** What the scale has said for this long counts as what's on it. Decaid's zero at the start of a shot is newer than that. */
const SETTLED_MS = 300;
/** Decaid zeroes the scale within this long of the tap, or not at all. */
const ZEROED_WITHIN_MS = 3_000;
/** In g. The scale says 0, or as good as. */
const ZERO = 3;
/** Closer to the target than this, the usual time is as good. */
export const NEAR = 0.05;

/** Up to this many seconds of steam only clean the wand. */
export const PURGE = 5;
/** So many times is a habit. */
const HABIT = 3;

/** Somebody stops the steam early, or late, again and again. */
export interface StopHabit {
  readonly isEarly: boolean;
  /** `count` of the last `of` times. */
  readonly count: number;
  readonly of: number;
  /** What the usual time would be, if it were theirs. */
  readonly seconds: number;
}

/** The milk of this drink: which, how much, and how long to steam it. */
export interface MilkStep {
  readonly milk: Milk;
  /** How much to steam. Some of it may be left over. */
  readonly target: Grams;
  /** For this drink only, because it's the drink's own amount that's kept. */
  changeTarget(grams: Grams): void;
  /** How much of it goes into the drink, weighed cold. */
  readonly inDrink: Grams;
  changeInDrink(grams: Grams): void;
  /** What was poured in, or until that's known, what should be. */
  readonly inPitcher: Grams;
  /** The least of this milk that steams well. */
  readonly least: Grams;
  changeLeast(grams: Grams): void;
  /** Saves it at once, for a button that says what it saves. */
  makeLeast(grams: Grams): void;
  /** What's in the pitcher, or what will be, is less than it takes to steam well. */
  readonly isTooLittle: boolean;
  readonly weighing: Weighing;
  /** What's in the pitcher, as far as anybody knows. */
  readonly grams: Grams | undefined;
  /** Zeroes the scale, with the empty pitcher on it or with nothing. */
  zero(): Promise<CommandResult>;
  weighAgain(): void;
  /** In seconds. */
  readonly time: number;
  /** For the target. It's different from `time` when that follows what was weighed. */
  readonly usualTime: number;
  /** The same, as it's saved. */
  readonly savedTime: number;
  /** What it would be if nobody had turned it, if they did. */
  readonly was: number | undefined;
  /** For this drink, until it's saved. The same goes for everything else that's changed here. */
  changeTime(seconds: number): void;
  readonly isFitted: boolean;
  readonly extra: number;
  /** When the machine stops by itself. */
  readonly end: number;
  /** Whether this drink has a time of its own with this milk, or shares the milk's. */
  readonly hasOwnTime: boolean;
  setOwnTime(isOwn: boolean): void;
  /** Everything that a tap needs, as the Steam tab has it. */
  readonly steam: SteamSettings;
  changeSteam(part: Partial<SteamSettings>): void;
  /** Nobody has calibrated this milk, or set its time. */
  readonly isEstimate: boolean;
  /** The steam isn't what it was when the milk was calibrated, so the time may be off. */
  readonly isCalibrationOff: boolean;
  readonly habit: StopHabit | undefined;
  /** Uses the time that somebody really steams for, or doesn't. Either way it isn't asked again until there's a new habit. */
  answerHabit(isRight: boolean): void;
}

/** How long this drink's milk is steamed, as it's saved, without what somebody turned or weighed. */
export function usualSteamTime({ drinks, steamOptions }: Kitchen, kind: DrinkKind, milk: Milk): number {
  const settings = settingsOf(drinks.now, kind);
  const rate = settings.ownTimes[milk.id] ?? secondsPerGram(milk);
  return within(STEAM_TIMES, rate * steamedFor(settings, leastFor(steamOptions.now, milk.density)));
}

/** `isWaiting` is while the drink is at its milk, and only then does the scale mean milk. */
export function createMilk(
  station: Station,
  kitchen: Kitchen,
  kind: () => DrinkKind,
  turned: Turned,
  isWaiting: () => boolean,
  shotWeight: () => number | undefined,
) {
  const { milks, drinks, steamOptions } = kitchen;
  const [weighing, setWeighing] = createSignal<Weighing>(WAITING);
  // The same, but up to date at once.
  let latest: Weighing = WAITING;
  const show = (next: Weighing) => {
    if (next !== latest) setWeighing((latest = next));
  };
  /** The same again, for `underSpout`. It also follows when nobody wants their milk weighed. */
  let sees: Weighing = WAITING;
  /** What the scale said last, once it was steady. */
  let settled: number | undefined;
  /** A shot has just started and Decaid zeroes the scale, which said `was`. */
  let zeroes: { readonly was: number; readonly since: number } | undefined;
  /** What has been steamed of this milk already, before it was stopped. */
  const [steamed, setSteamed] = createSignal(0);

  const milk = () => turned.milkUsed;
  const settings = () => turned.settings;
  const ownTime = createMemo(() => settings().ownTimes[milk().id]);
  const savedRate = createMemo(() => ownTime() ?? secondsPerGram(milk()));
  const perGram = createMemo(() => turned.milk.rate ?? savedRate());
  const hasOwnTime = () => turned.milk.isOwnTime ?? ownTime() !== undefined;
  const least = createMemo(() => {
    const { leastMilk = steamOptions.now.leastMilk } = turned;
    return leastFor({ ...steamOptions.now, leastMilk }, milk().density);
  });
  /** What somebody wants to steam this time, whatever the drink and the pitcher need. */
  const [chosen, setChosen] = createSignal<{ readonly kind: DrinkKind; readonly grams: Grams }>();
  const target = createMemo(() => {
    const now = chosen();
    return now?.kind === kind() ? now.grams : steamedFor(settings(), least());
  });
  const inDrink = createMemo(() => (settings().milk < target() ? settings().milk : target()));
  const weight = () => station.scale?.readings?.weight;
  const grams = createMemo(() => {
    if (!steamOptions.now.weighsMilk) return undefined;
    const known = milkIn(weighing(), weight());
    return known === undefined ? undefined : inGrams(Math.round(known));
  });
  /** What the time goes by, in g. Only what's steady, or it would run up with the milk. */
  const timedFor = createMemo(() => {
    const now = weighing();
    const { weighsMilk, fitsTime } = steamOptions.now;
    const aim = target();
    if (!weighsMilk || !fitsTime || (now.type !== "weighed" && now.type !== "lifted")) return aim;
    return Math.abs(now.grams - aim) > aim * NEAR ? now.grams : aim;
  });
  const secondsFor = (amount: number, rate = perGram()) => within(STEAM_TIMES, rate * amount);
  const time = createMemo(() => secondsFor(timedFor()));
  const end = createMemo(() => stopsAt(time(), steamOptions.now));

  createEffect(isWaiting, (waits) => {
    if (!waits) return;
    show((sees = untrack(() => begin(weight(), shotWeight()))));
    settled = undefined;
    zeroes = undefined;
    const steady = createSteady();
    const timer = setInterval(() => {
      const said = untrack(weight);
      if (said === undefined) return;
      if (zeroes) {
        const { was, since } = zeroes;
        const isZeroed = Math.abs(said) < ZERO;
        // Until it's there, what it says is from before or from halfway.
        if (!isZeroed && Date.now() - since < ZEROED_WITHIN_MS) return;
        zeroes = undefined;
        if (isZeroed) {
          show(afterZero(latest, was));
          sees = afterZero(sees, was);
        }
      }
      const reading = steady(said, Date.now());
      if (reading.forMs >= SETTLED_MS) settled = said;
      // Steam leaves water in the milk, so after some of it the pitcher no longer says how much milk was poured.
      const isMilkOnly = untrack(() => steamed() === 0 && !isRunning());
      if (!isMilkOnly) return;
      sees = weigh(sees, reading);
      if (untrack(() => steamOptions.now.weighsMilk)) show(weigh(latest, reading));
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  });
  // Another milk after some steaming is a new pitcher.
  createEffect(
    // A memo, or any other change to the milk would do.
    createMemo(() => milk().id),
    () => {
      if (untrack(steamed) === 0) return;
      setSteamed(0);
      step.weighAgain();
    },
    { defer: true },
  );
  /** Steam shakes the machine, and what's on the scale then isn't milk. */
  const isRunning = () => station.runs.latest !== undefined && station.runs.latest.phase !== "over";

  /** Saves it for everybody who shares this time. `rate` is seconds for each gram. */
  function setRate(rate: number): void {
    const { own, id } = untrack(() => ({ own: ownTime(), id: milk().id }));
    if (own === undefined) milks.change((now) => withMilk(now, id, { pace: paceOf(rate, untrack(milk)) }));
    else {
      const which = untrack(kind);
      drinks.change((now) => {
        const { ownTimes } = settingsOf(now, which);
        // A style can make it longer, and what's saved is without that.
        const usual = (rate * (ownTimes[id] ?? own)) / own;
        return withDrink(now, which, { ownTimes: { ...ownTimes, [id]: usual } });
      });
    }
  }
  const habit = createMemo((): StopHabit | undefined => {
    const stops = milk().stops ?? [];
    for (const isEarly of [true, false]) {
      const off = stops.filter((stop) => (isEarly ? stop < 1 - NEAR : stop > 1 + NEAR)).sort((a, b) => a - b);
      const middle = off[Math.floor(off.length / 2)];
      if (off.length < HABIT || middle === undefined) continue;
      return { isEarly, count: off.length, of: stops.length, seconds: secondsFor(target(), perGram() * middle) };
    }
    return undefined;
  });

  const inPitcher = (): Grams => {
    const now = weighing();
    return now.type === "weighed" || now.type === "lifted" ? inGrams(milkIn(now, undefined) ?? now.grams) : target();
  };

  const step: MilkStep = {
    get milk() {
      return milk();
    },
    get target() {
      return target();
    },
    changeTarget: (grams) => setChosen({ kind: untrack(kind), grams }),
    get inDrink() {
      return inDrink();
    },
    changeInDrink(grams) {
      // There can't be more in the drink than what's steamed.
      setChosen((now) => now && { ...now, grams: now.grams > grams ? now.grams : grams });
      turned.turnDrink({ milk: grams });
    },
    get inPitcher() {
      return inPitcher();
    },
    get least() {
      return least();
    },
    changeLeast(grams) {
      const { density } = untrack(milk);
      turned.turnLeast(asLeast(grams, density));
    },
    makeLeast(grams) {
      const { density } = untrack(milk);
      const leastMilk = asLeast(grams, density);
      turned.turnLeast(leastMilk);
      steamOptions.change((now) => ({ ...now, leastMilk }));
    },
    get isTooLittle() {
      return inPitcher() < least() * (1 - NEAR);
    },
    get weighing() {
      return weighing();
    },
    get grams() {
      return grams();
    },
    async zero() {
      const held = latest;
      const from = untrack(weight) ?? 0;
      // Whatever is in the pitcher by now counts as the pitcher too.
      show({
        type: "zeroing",
        pitcher: from - emptyScale(held),
        from,
        cup: held.type === "waiting" ? held.cup : undefined,
      });
      const result = (await station.scale?.tare()) ?? { type: "unreachable" };
      // The scale has said 0 since, so it worked, even if milk was already on it before that was noticed.
      if (latest.type !== "zeroing") return { type: "done" };
      if (result.type !== "done") show(held);
      return result;
    },
    weighAgain: () => show(weighAgain(latest, untrack(weight))),
    get time() {
      return time();
    },
    get usualTime() {
      return secondsFor(target());
    },
    get savedTime() {
      return secondsFor(target(), savedRate());
    },
    get was() {
      const was = secondsFor(timedFor(), savedRate());
      return was === time() ? undefined : was;
    },
    changeTime(seconds) {
      untrack(() => turned.turnMilk({ rate: seconds / timedFor(), isOwnTime: hasOwnTime() }));
    },
    get isFitted() {
      return timedFor() !== target();
    },
    get extra() {
      return extraTime(time(), steamOptions.now);
    },
    get end() {
      return end();
    },
    get hasOwnTime() {
      return hasOwnTime();
    },
    setOwnTime: (isOwnTime) => turned.turnMilk({ isOwnTime, rate: untrack(perGram) }),
    get steam() {
      const { flow, temperature } = milk();
      return { seconds: time(), flow, temperature };
    },
    changeSteam({ seconds, ...part }) {
      if (seconds !== undefined) step.changeTime(seconds);
      if (Object.keys(part).length > 0) turned.turnMilk(part);
    },
    get isEstimate() {
      // A time that was turned and put back is still one.
      return ownTime() === undefined && step.was === undefined && isEstimate(milk());
    },
    get isCalibrationOff() {
      const { calibratedAt, flow, temperature } = milk();
      return calibratedAt !== undefined && (calibratedAt.flow !== flow || calibratedAt.temperature !== temperature);
    },
    get habit() {
      return habit();
    },
    answerHabit(isRight) {
      const { next, amount, id } = untrack(() => ({ next: habit(), amount: target(), id: milk().id }));
      if (isRight && next) {
        const rate = next.seconds / amount;
        setRate(rate);
        turned.turnMilk({ rate, isOwnTime: untrack(hasOwnTime) });
      }
      milks.change((now) => withMilk(now, id, { stops: [] }));
    },
  };
  return {
    step,
    steamed,
    setSteamed,
    /** The drink has had its steam. When the machine stopped it, that says nothing about what somebody wants. */
    remember(seconds: number): void {
      const { wanted, stop, now } = untrack(() => ({
        wanted: time(),
        stop: end(),
        now: milk(),
      }));
      if (seconds === 0 || seconds > stop - 1) return;
      const stops = [...(now.stops ?? []), seconds / wanted].slice(-STOPS_KEPT);
      milks.change((all) => withMilk(all, now.id, { stops }));
    },
    /** From just before the tap that somebody has just made. `undefined` without a scale. */
    underSpout(): UnderSpout | undefined {
      const { now, weighs } = untrack(() => ({ now: weight(), weighs: steamOptions.now.weighsMilk }));
      return now === undefined ? undefined : underSpout(weighs ? latest : sees, settled ?? now);
    },
    /** A shot has started that isn't the next drink, and Decaid zeroes the scale for it all the same. */
    scaleWillZero(): void {
      const was = settled ?? untrack(weight);
      if (was !== undefined && Math.abs(was) >= ZERO) zeroes = { was, since: Date.now() };
    },
    /** For another drink. */
    forget(): void {
      setChosen(undefined);
      setSteamed(0);
      show(WAITING);
    },
    settings(): SettingsChange {
      const { flow, temperature } = milk();
      return { steam: { flow, temperature, seconds: Math.max(1, Math.round(end() - steamed())) } };
    },
  };
}
