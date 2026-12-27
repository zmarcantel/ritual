import { createContext, createEffect, createMemo, createSignal, untrack, useContext } from "solid-js";
import { isMaking } from "../station/machine-state.ts";
import type { Shot } from "../station/shots.ts";
import type { Station } from "../station/station.ts";
import { createRecipe, FIELDS, type RecipeEditor } from "./recipe.ts";

/** A step that's done by hand, before the machine does its part. */
export type StepName = "setup" | "brew";

/** How far the drink is. */
export type Stage =
  | StepName
  /** From the tap on the group head on, so also before there's any water. */
  | "pouring"
  /** The last drops are still falling. */
  | "settling"
  /** It's far from what it was meant to weigh. */
  | "stoppedEarly"
  | "done";

/** Below this part of its yield, a shot was stopped early. Closer than that, it's simply the shot. */
export const ENOUGH = 0.85;
/** As near to the dose as this, what's on the scale is taken for the beans. */
const NEARLY = 0.2;

/** The drink that's being made. It goes on while another tab is open. */
export interface Drink {
  readonly stage: Stage;
  readonly recipe: RecipeEditor;
  /** This drink's own, once there's water. */
  readonly shot: Shot | undefined;
  /** The last one that went well, to compare with. */
  readonly lastShot: Shot | undefined;
  /** Whether the beans were on the scale. If not, Brew still weighs them. */
  readonly isWeighed: boolean;
  /** The old puck is still in the machine. */
  readonly hasOldPuck: boolean;
  /** Opens a step. Only before the shot. */
  open(step: StepName): void;
  /** Takes a shot that was stopped early as it is. */
  accept(): void;
  /** Begins the next one. */
  startNew(): void;
  /** Back to the first step, with what was changed put back. */
  startOver(): void;
  /** Takes that back. `undefined` when there's nothing to take back. */
  readonly undo: (() => void) | undefined;
}

export function createDrink(station: Station): Drink {
  const recipe = createRecipe(station);
  const [step, setStep] = createSignal<StepName>("setup");
  const [isWeighed, setIsWeighed] = createSignal(false);
  const [hasOldPuck, setHasOldPuck] = createSignal(false);
  /** Shots up to this one belong to earlier drinks. */
  const [shotsBefore, setShotsBefore] = createSignal(untrack(() => station.shots.latest?.number ?? 0));
  /** The number of the shot that somebody took as it is. */
  const [accepted, setAccepted] = createSignal<number>();
  const [lastShot, setLastShot] = createSignal<Shot>();
  const [undo, setUndo] = createSignal<() => void>();

  const isBrewing = createMemo(() => {
    const machine = station.machine;
    const state = machine?.readings?.state;
    return state?.type === "espresso" && isMaking(state) && machine?.profile?.isForDrinking !== false;
  });
  const shot = createMemo(() => {
    const { latest } = station.shots;
    return latest && latest.number > shotsBefore() ? latest : undefined;
  });
  /** How the shot went, once it's over. That it's making the next one already doesn't matter. */
  const outcome = createMemo(() => {
    const mine = shot();
    if (mine?.phase !== "over") return undefined;
    return isEnough(mine) || accepted() === mine.number ? "done" : "stoppedEarly";
  });
  const stage = createMemo((): Stage => {
    const mine = shot();
    if (isBrewing() || mine?.phase === "pouring") return "pouring";
    if (!mine) return step();
    if (mine.phase === "settling") return "settling";
    return outcome() ?? step();
  });

  function startNew(): void {
    const { mine, before, latest } = untrack(() => ({ mine: shot(), before: outcome(), latest: station.shots.latest }));
    if (mine && before === "done") setLastShot(mine);
    setShotsBefore(latest?.number ?? 0);
    setHasOldPuck(before === "stoppedEarly");
    setIsWeighed(false);
    setStep("setup");
    setUndo(undefined);
    recipe.settle();
  }

  createEffect(
    () => isBrewing(),
    (brews) => {
      if (!brews) return;
      setUndo(undefined);
      // Somebody went on without a word to the tablet, so this is the next drink.
      if (untrack(() => shot()?.phase) === "over") startNew();
      setStep("brew");
      setHasOldPuck(false);
    },
  );
  createEffect(
    () => {
      const weight = station.scale?.readings?.weight;
      return stage() === "setup" && weight !== undefined && Math.abs(weight / recipe.dose - 1) <= NEARLY;
    },
    (isThere) => {
      if (isThere) setIsWeighed(true);
    },
  );

  return {
    get stage() {
      return stage();
    },
    recipe,
    get shot() {
      return shot();
    },
    get lastShot() {
      return lastShot();
    },
    get isWeighed() {
      return isWeighed();
    },
    get hasOldPuck() {
      return hasOldPuck();
    },
    open(next) {
      setUndo(undefined);
      setStep(next);
    },
    accept: () => setAccepted(shot()?.number),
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
