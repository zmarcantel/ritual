import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import { hasOverlay } from "../components/overlay.ts";
import type { Kitchen } from "../kitchen/kitchen.ts";
import { aboutDrink, chocolateFor, madeLately, type About, type Addition, type DrinkKind } from "../kitchen/drinks.ts";
import type { SettingsChange } from "../station/machine.ts";
import { isMaking } from "../station/machine-state.ts";
import type { Run } from "../station/runs.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { isAboutDose, watchBeans, type Beans } from "./beans.ts";
import { limitFor } from "./hot-water.ts";
import { waterIn } from "./hot-water.ts";
import { createMilk, PURGE, type MilkStep } from "./milk.ts";
import { createRecipe, FIELDS, type RecipeEditor } from "./recipe.ts";
import { createTurned, type Turned } from "./turned.ts";
import { createSteady, type UnderSpout } from "./weighing.ts";

/** What somebody does by hand before the machine does its part. */
export type StepName = "setup" | "brew" | Addition;
/** A step whose page is still there once it's done. Water has nothing that the summary doesn't say. */
export type LookBack = Exclude<StepName, "water">;

/** How far the drink is. */
export type Stage =
  | StepName
  /** From the tap on the group head on, so also before there's any water. */
  | "pouring"
  /** The last drops are still falling. */
  | "settling"
  /** It's done, and the milk is next, but the cup is still under the spout. */
  | "dripping"
  /** It's far from what it was meant to weigh. */
  | "stoppedEarly"
  /** From the tap on, and while the wand is purged. */
  | "steaming"
  /** The steam was stopped so soon that somebody may want to go on. The next tap on Steam does only the rest. */
  | "steamStopped"
  | "pouringWater"
  | "done";

/** Below this part of its yield, a shot was stopped early. Closer than that, it's simply the shot. */
export const ENOUGH = 0.85;
/** From this part of its time or its amount on, whoever stops the steam or the water meant to. */
const MEANT_TO_STOP = 0.6;
/** This little water is only a drip, in ml. */
const DRIP = 5;

/** An espresso that was tapped while the milk waited, and stopped. */
export interface Mistake {
  /** Why it looked like one. */
  readonly underSpout: Exclude<UnderSpout, "other">;
  /** Somebody wants it after all, on a machine that only starts from the group head. */
  readonly waitsForTap: boolean;
}

/** The drink that's being made. It goes on while another tab is open. */
export interface Drink {
  readonly kind: DrinkKind;
  readonly about: About;
  /** Makes it another drink. What's been done already stays, as far as that one needs it too. */
  become(kind: DrinkKind): void;
  readonly stage: Stage;
  /** An earlier step that somebody looks back at, after the shot. */
  readonly looksAt: LookBack | undefined;
  /** What it still needs, once everything before that is done. */
  readonly waitsFor: Addition | undefined;
  readonly milk: MilkStep;
  /** What it was before somebody made it another drink. A new object each time. */
  readonly became: { readonly from: DrinkKind } | undefined;
  /** What somebody turned for it. That's only for this one, until it's saved. */
  readonly turned: Turned;
  /** How much chocolate a hot chocolate takes, in g. */
  readonly chocolate: number;
  changeChocolate(grams: number): void;
  /** The steam or water that's running for this drink. */
  readonly run: Run | undefined;
  /** What's been added so far: seconds of steam, or ml of water. */
  readonly added: number;
  /** Long enough that whoever stopped the steam meant to. */
  readonly isSteamed: boolean;
  /** Its milk is steamed, and still in the pitcher. Everything else is done, so the next tap at the machine is for the next drink. */
  readonly isToPour: boolean;
  /** In how many seconds the summary opens by itself, because whoever pours has no hand free. */
  readonly summaryIn: number | undefined;
  /** Goes on without the rest, or once the milk is in the cup. */
  finish(): void;
  /** What the next tap on the group head should make. */
  readonly settings: SettingsChange;
  /** The espresso that was just made, which this drink could be made from. */
  readonly spareShot: Shot | undefined;
  /** Whether that's worth offering: an espresso that's been standing for minutes has been drunk, or is cold. */
  readonly isSpareShotFresh: boolean;
  useSpareShot(): void;
  readonly recipe: RecipeEditor;
  /** This drink's own, once there's water. */
  readonly shot: Shot | undefined;
  /** The last one that went well, to compare with. */
  readonly lastShot: Shot | undefined;
  /** Whether the beans were on the scale. If not, Brew still weighs them. */
  readonly isWeighed: boolean;
  /** The old puck is still in the machine. */
  readonly hasOldPuck: boolean;
  /** Opens a step. After the shot, that's only to look. The milk or water before there's a shot takes the spare one. */
  open(step: StepName | "summary"): void;
  /** Takes a shot that was stopped early as it is. Or says that one is over, when Decaid lost the machine. */
  accept(): void;
  /** Begins the next one. */
  startNew(): void;
  /** Back to the first step, with what was changed put back. */
  startOver(): void;
  /** Until somebody says what they meant. The next espresso isn't stopped, because nobody taps by mistake twice. */
  readonly mistake: Mistake | undefined;
  /** It was meant. On a machine that starts from the screen, that's still to be done. */
  brewAnyway(): void;
  /** It was a mistake, so the milk is next, as it was. */
  backToMilk(): void;
  /** Takes that back. `undefined` when there's nothing to take back. */
  readonly undo: (() => void) | undefined;
}

/** How long after a shot it's offered for another drink. */
export const FRESH_MS = 2 * 60_000;

/** In seconds, for swirling the milk and pouring it. */
export const TIME_TO_POUR = 10;

const LOOK_EVERY_MS = 100;

/** `isElsewhere` is while steam and water are for something else than a drink, such as calibrating a milk. */
export function createDrink(station: Station, kitchen: Kitchen, isElsewhere: () => boolean = () => false): Drink {
  const recipe = createRecipe(station);
  const [step, setStep] = createSignal<StepName>("setup");
  const [isWeighed, setIsWeighed] = createSignal(false);
  const [hasOldPuck, setHasOldPuck] = createSignal(false);
  /** Shots up to this one belong to earlier drinks. */
  const [shotsBefore, setShotsBefore] = createSignal(untrack(() => station.shots.latest?.number ?? 0));
  /** The number of the shot that somebody took as it is. */
  const [accepted, setAccepted] = createSignal<number>();
  /** The number of the shot that the milk has opened for. It doesn't go back, also when the cup does. */
  const [movedOn, setMovedOn] = createSignal<number>();
  const [lastShot, setLastShot] = createSignal<Shot>();
  const [undo, setUndo] = createSignal<() => void>();
  const kind = () => kitchen.drinks.now.chosen;
  const about = createMemo(() => aboutDrink(kitchen.drinks.now, kind()));
  const [looksAt, setLooksAt] = createSignal<LookBack>();
  /** How the steam or water went. */
  const [addition, setAddition] = createSignal<"waiting" | "stopped" | "done">("waiting");
  const [isToPour, setIsToPour] = createSignal(false);
  const [summaryIn, setSummaryIn] = createSignal(TIME_TO_POUR);
  const [water, setWater] = createSignal(0);
  const [spareShot, setSpareShot] = createSignal<Shot>();
  const [isJustOver, setIsJustOver] = createSignal(false);
  /** Steam and water up to this run were for something else. Beside a signal, because Solid applies a change a moment later. */
  let runsBefore = 0;
  const [counted, setCounted] = createSignal(0);
  const countRuns = () => setCounted((runsBefore = untrack(() => station.runs.latest?.number ?? 0)));

  const isBrewing = createMemo(() => {
    const machine = station.machine;
    const state = machine?.readings?.state;
    if (station.guard.stopped === "mistake") return false;
    return state?.type === "espresso" && isMaking(state) && machine?.profile?.isForDrinking !== false;
  });
  const shot = createMemo(() => {
    const { latest } = station.shots;
    return latest && latest.number > shotsBefore() ? latest : undefined;
  });
  /** How the shot went, once it's over. That it's making the next one already doesn't matter. */
  const outcome = createMemo(() => {
    const mine = shot();
    if (!mine) return undefined;
    // While nobody can see the machine, only whoever stands beside it knows that the shot is over.
    if (mine.phase !== "over") return mine.phase === "unseen" && accepted() === mine.number ? "done" : undefined;
    return isEnough(mine) || accepted() === mine.number ? "done" : "stoppedEarly";
  });
  const isReadyForMore = () => (about().hasCoffee ? outcome() === "done" : step() === "milk");
  const waitsFor = createMemo(() => {
    const { adds } = about();
    return adds && isReadyForMore() && addition() !== "done" ? adds : undefined;
  });
  const run = createMemo(() => {
    const { latest } = station.runs;
    const what = waitsFor() === "milk" ? "steam" : waitsFor() === "water" ? "hotWater" : undefined;
    return latest && !isElsewhere() && latest.what === what && latest.phase !== "over" && latest.number > counted()
      ? latest
      : undefined;
  });
  function additionStage(): Stage {
    if (run()) return waitsFor() === "milk" ? "steaming" : "pouringWater";
    // Another milk after that is a new pitcher.
    if (addition() === "stopped" && milk.steamed() > 0) return "steamStopped";
    return waitsFor() ?? "done";
  }
  /** Only for milk: that needs the scale, and the cup has to make way for the pitcher anyway. */
  const isCupThere = createMemo(() => {
    const mine = shot();
    if (mine?.phase !== "over" || waitsFor() !== "milk" || movedOn() === mine.number) return false;
    return !station.shots.isCupLifted && station.scale?.readings !== undefined && !run();
  });

  const turned = createTurned(kitchen, kind);
  const milk = createMilk(
    station,
    kitchen,
    kind,
    turned,
    () => waitsFor() === "milk" && !isElsewhere() && !isCupThere(),
    () => shot()?.weight,
  );
  const [mistake, setMistake] = createSignal<Mistake>();
  /** Asked at the start of a shot. */
  function isMistake(): boolean {
    if (untrack(() => mistake() !== undefined || waitsFor() !== "milk" || isElsewhere())) return false;
    const isDripping = untrack(isCupThere);
    const what = isDripping ? "finishedShot" : milk.underSpout();
    if (what === undefined || what === "other") return false;
    if (!isDripping) milk.scaleWillZero();
    setMistake({ underSpout: what, waitsForTap: false });
    return true;
  }
  station.guard.stopsMistakes(isMistake);
  // They went on with the milk, whatever is on screen. Or there's nothing to go back to any more.
  createEffect(
    createMemo(() => waitsFor() !== "milk" || run() !== undefined),
    (isOver) => {
      if (isOver) setMistake(undefined);
    },
  );
  const waterFor = () => turned.settings.water;

  const stage = createMemo((): Stage => {
    const mine = shot();
    if (isBrewing() || mine?.phase === "pouring") return "pouring";
    if (mine?.phase === "unseen" && !outcome()) return "pouring";
    if (!mine)
      return about().hasCoffee ? step() : step() === "milk" ? (waitsFor() ? additionStage() : "done") : "setup";
    if (mine.phase === "settling") return "settling";
    if (outcome() === "stoppedEarly") return "stoppedEarly";
    if (isCupThere()) return "dripping";
    return waitsFor() ? additionStage() : "done";
  });
  // Once the cup, the scale or the wait for steam is gone, that's it for this shot.
  createEffect(
    createMemo(() => (waitsFor() === "milk" && !isCupThere() ? shot()?.number : undefined)),
    (number) => {
      if (number !== undefined) setMovedOn(number);
    },
  );
  function startAddition(): void {
    countRuns();
    setAddition("waiting");
    setIsToPour(false);
    setWater(0);
    milk.forget();
    turned.forget();
  }
  /** What has just run, up to its end. */
  function runIsOver(over: Run): void {
    if (over.what === "steam") {
      if (over.seconds <= PURGE) return;
      const seconds = untrack(milk.steamed) + over.seconds;
      milk.setSteamed(seconds);
      if (!untrack(() => isLongEnough(seconds))) return void setAddition("stopped");
      setAddition("done");
      setSummaryIn(TIME_TO_POUR);
      setIsToPour(true);
      milk.remember(seconds);
      return;
    }
    const ml = amountOf(over);
    if (ml <= DRIP) return;
    const all = untrack(water) + ml;
    setWater(all);
    if (all >= untrack(waterFor).amount * MEANT_TO_STOP) setAddition("done");
  }
  const isLongEnough = (seconds: number) => seconds >= milk.step.time * MEANT_TO_STOP;
  const amountOf = (run: Run) => untrack(() => waterIn(run, station.scale !== undefined));

  function startNew(): void {
    const { mine, before, latest } = untrack(() => ({ mine: shot(), before: outcome(), latest: station.shots.latest }));
    if (mine && before === "done") setLastShot(mine);
    setSpareShot(before === "done" && untrack(kind) === "espresso" ? mine : undefined);
    startAddition();
    setLooksAt(undefined);
    setShotsBefore(latest?.number ?? 0);
    setHasOldPuck(before === "stoppedEarly");
    setIsWeighed(false);
    setStep("setup");
    setUndo(undefined);
    recipe.settle();
  }

  function useSpareShot(): void {
    const spare = untrack(spareShot);
    if (!spare) return;
    setSpareShot(undefined);
    setShotsBefore(spare.number - 1);
    // They want its milk now.
    setMovedOn(spare.number);
  }

  createEffect(
    createMemo(() => {
      const { latest } = station.shots;
      return latest?.phase === "over" ? latest.number : undefined;
    }),
    (over) => {
      setIsJustOver(over !== undefined);
      if (over === undefined) return;
      const timer = setTimeout(() => setIsJustOver(false), FRESH_MS);
      return () => clearTimeout(timer);
    },
  );

  // Steam from before the milk's turn, such as to warm the wand, isn't this drink's.
  createEffect(waitsFor, (waits) => {
    if (waits && untrack(() => station.runs.latest?.phase) === "over") countRuns();
  });
  createEffect(
    () => {
      const { latest } = station.runs;
      return latest?.phase === "over" ? { over: latest, waits: waitsFor() } : undefined;
    },
    (now) => {
      if (!now || now.over.number <= runsBefore) return;
      countRuns();
      if (untrack(isElsewhere)) return;
      if (now.waits === (now.over.what === "steam" ? "milk" : now.over.what === "hotWater" ? "water" : "none")) {
        runIsOver(now.over);
      }
    },
  );
  createEffect(run, (now) => {
    if (now) setLooksAt(undefined);
  });
  createEffect(isToPour, (waits) => {
    if (!waits) return;
    let left = TIME_TO_POUR;
    const timer = setInterval(() => {
      left -= 1;
      if (left > 0) setSummaryIn(left);
      else setIsToPour(false);
    }, 1_000);
    return () => clearInterval(timer);
  });
  createEffect(
    () => isBrewing(),
    (brews) => {
      if (!brews) return;
      setUndo(undefined);
      setIsToPour(false);
      // Somebody went on without a word to the tablet, so this is the next drink.
      if (untrack(() => outcome() !== undefined || waitsFor() !== undefined)) startNew();
      // The machine makes coffee, whatever was chosen here.
      if (!untrack(about).hasCoffee) kitchen.drinks.change((now) => ({ ...now, chosen: "espresso" }));
      setSpareShot(undefined);
      setStep("brew");
      setHasOldPuck(false);
    },
  );
  createEffect(
    () => {
      const weight = station.scale?.readings?.weight;
      return stage() === "setup" && weight !== undefined && isAboutDose(weight, recipe.dose);
    },
    (isThere) => {
      if (isThere) setIsWeighed(true);
    },
  );

  // They're at the grinder with the beans, so the next thing on the tablet is Brew. Back on Setup, it begins again.
  createEffect(
    createMemo(() => stage() === "setup" && about().hasCoffee),
    (weighs) => {
      if (!weighs) return;
      let beans: Beans = "waiting";
      const steady = createSteady();
      const timer = setInterval(() => {
        const { weight, dose } = untrack(() => ({ weight: station.scale?.readings?.weight, dose: recipe.dose }));
        if (weight === undefined) return;
        beans = watchBeans(beans, steady(weight, Date.now()), dose);
        if (beans !== "taken") return;
        // Not under the hands of somebody who's choosing a coffee.
        if (hasOverlay()) beans = "waiting";
        else setStep("brew");
      }, LOOK_EVERY_MS);
      return () => clearInterval(timer);
    },
  );

  // Not when it's chosen, because somebody may only be looking. A memo, or its own change would run it again.
  createEffect(
    createMemo(() => (stage() === "done" && (shot() !== undefined || addition() === "done") ? kind() : undefined)),
    (made) => {
      if (made) kitchen.drinks.change((now) => madeLately(now, made));
    },
  );

  const hasCoffee = (which: DrinkKind) => untrack(() => aboutDrink(kitchen.drinks.now, which).hasCoffee);
  const [became, setBecame] = createSignal<{ readonly from: DrinkKind }>();
  function become(next: DrinkKind): void {
    const before = untrack(kind);
    if (next === before) return;
    setBecame({ from: before });
    setUndo(undefined);
    setLooksAt(undefined);
    // It's finished, so this is about the next one. And a hot chocolate can't do anything with a shot.
    if (untrack(stage) === "done" || !hasCoffee(next) || !hasCoffee(before)) startNew();
    kitchen.drinks.change((now) => ({ ...now, chosen: next }));
  }

  return {
    get kind() {
      return kind();
    },
    get about() {
      return about();
    },
    become,
    get looksAt() {
      return looksAt();
    },
    get waitsFor() {
      return waitsFor();
    },
    milk: milk.step,
    get became() {
      return became();
    },
    turned,
    get chocolate() {
      const rate = turned.drink.chocolate ?? kitchen.drinks.now.chocolate;
      return chocolateFor(turned.settings.milk, rate);
    },
    changeChocolate: (grams) => turned.turnDrink({ chocolate: grams / untrack(() => turned.settings.milk) }),
    get run() {
      return run();
    },
    get added() {
      const now = run();
      if (about().adds === "milk") return milk.steamed() + (now?.seconds ?? 0);
      return water() + (now ? Math.max(0, waterIn(now, station.scale !== undefined)) : 0);
    },
    get isSteamed() {
      return isLongEnough(milk.steamed() + (run()?.seconds ?? 0));
    },
    get isToPour() {
      return isToPour();
    },
    get summaryIn() {
      return isToPour() ? summaryIn() : undefined;
    },
    finish: () => {
      if (untrack(isToPour)) return void setIsToPour(false);
      setLooksAt(undefined);
      setAddition("done");
      milk.remember(untrack(milk.steamed));
    },
    get settings() {
      if (waitsFor() === "milk") return milk.settings();
      if (waitsFor() !== "water") return {};
      const { amount, temperature, flow } = waterFor();
      const volume = Math.max(1, Math.round(amount - water()));
      return { hotWater: { temperature, flow, volume, seconds: limitFor(volume, flow) } };
    },
    get spareShot() {
      return about().adds && about().hasCoffee ? spareShot() : undefined;
    },
    get isSpareShotFresh() {
      return isJustOver();
    },
    useSpareShot,
    get stage() {
      return stage();
    },
    recipe,
    get shot() {
      return shot();
    },
    get lastShot() {
      // It's this one again, if this drink is made from the shot that was spare.
      return lastShot()?.number === shot()?.number ? undefined : lastShot();
    },
    get isWeighed() {
      return isWeighed();
    },
    get hasOldPuck() {
      return hasOldPuck();
    },
    open(next) {
      setUndo(undefined);
      if (next === "summary") {
        setIsToPour(false);
        setLooksAt(undefined);
        return;
      }
      // Somebody who pulled an espresso and wants milk in it after all.
      const { adds, hasCoffee } = untrack(about);
      if (next === adds && hasCoffee && untrack(() => !shot())) return useSpareShot();
      if (next === "milk") setMovedOn(untrack(shot)?.number);
      if (untrack(stage) === "done") {
        if (next !== "water") setLooksAt(next);
      } else if (untrack(waitsFor) && untrack(shot)) {
        // While it drips, Brew is where they are.
        const isHere = next === "brew" && untrack(stage) === "dripping";
        setLooksAt((next === "setup" || next === "brew") && !isHere ? next : undefined);
      } else setStep(next);
    },
    accept() {
      const number = untrack(() => shot()?.number);
      setAccepted(number);
      setMovedOn(number);
    },
    startNew,
    startOver() {
      const { dose, targetYield, grind, temperature } = recipe;
      const back = step();
      recipe.reset(FIELDS);
      setStep("setup");
      // Setting a signal to a function would call it.
      setUndo(() => () => {
        recipe.change({
          dose,
          targetYield,
          ...(grind === undefined ? {} : { grind }),
          ...(temperature === undefined ? {} : { temperature }),
        });
        setStep(back);
        setUndo(undefined);
      });
    },
    get mistake() {
      return mistake();
    },
    brewAnyway: () => setMistake((now) => now && { ...now, waitsForTap: true }),
    backToMilk: () => {
      setLooksAt(undefined);
      setMistake(undefined);
    },
    get undo() {
      return undo();
    },
  };
}

/** Without a weight or a target there's nothing to compare, so it counts as the shot. */
function isEnough({ weight, targetYield }: Shot): boolean {
  return weight === undefined || targetYield === undefined || weight >= targetYield * ENOUGH;
}

/** Hands the drink to every tab that has something to do with it. */
export const DrinkContext = createContext<Drink>();
export const useDrink = (): Drink => useContext(DrinkContext);
