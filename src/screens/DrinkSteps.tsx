import { createSignal, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Steps, type Step, type StepState } from "../components/Steps.tsx";
import { inVolume, useUnits } from "../components/units.ts";
import { useDrink, type StepName } from "../drink/drink.ts";
import { DrinkMenu } from "./DrinkMenu.tsx";
import styles from "./DrinkSteps.module.css";
import { doseAtGrind, ratioOf, resultOf, secondsOf } from "./words.ts";

type Shown = StepName | "summary";

let first: HTMLElement | undefined;
/** The drink's name, in the first step. It comes in when somebody goes on from Setup. */
export const drinkInSteps = (): HTMLElement | undefined => first;

/** Where you are in the drink. Its first step says which one it is, once that's settled. */
export function DrinkSteps(props: { readonly onEarlier?: () => void }) {
  const units = useUnits();
  const drink = useDrink();
  const [isAsking, setIsAsking] = createSignal(false);
  const [isMenuOpen, setIsMenuOpen] = createSignal(false);
  const about = () => drink.about;
  /** The one that's under way. */
  const now = (): Shown => {
    const { stage } = drink;
    if (stage === "setup") return "setup";
    if (stage === "milk" || stage === "steaming" || stage === "steamStopped" || drink.isToPour) return "milk";
    if (stage === "water" || stage === "pouringWater") return "water";
    return stage === "done" ? "summary" : "brew";
  };
  const shown = (): Shown => drink.looksAt ?? now();
  const isOver = () => now() === "summary";
  const isByHand = () => ["setup", "brew", "dripping", "milk", "water"].includes(drink.stage);
  /** A drink without coffee was made with none of what those two show. */
  const canLookBack = () => isByHand() || (isOver() && about().hasCoffee);
  const isUntouched = () =>
    !drink.isWeighed && drink.recipe.was("dose") === undefined && drink.recipe.was("grind") === undefined;
  /** The shot is there, and what's added to it isn't. Another drink that adds the same can still be made of it. */
  const canBecome = () =>
    about().hasCoffee && !drink.looksAt && (drink.stage === "milk" || drink.stage === "water")
      ? about().adds
      : undefined;

  const setup = (): Step<Shown> => {
    const common = {
      value: "setup",
      state: now() === "setup" ? "now" : about().hasCoffee && !drink.shot && isUntouched() ? "untouched" : "done",
      result: about().hasCoffee
        ? doseAtGrind(units, drink.recipe.dose, drink.recipe.grind)
        : units.written("weight", drink.chocolate),
      canOpen: canLookBack(),
    } as const;
    if (shown() === "setup") return { ...common, name: "Setup" };
    return {
      ...common,
      name: about().name,
      cup: about().cup,
      hasMenu: canBecome() !== undefined,
    };
  };
  const brew = (): Step<Shown> => {
    const state: StepState = now() === "setup" ? "ahead" : now() === "brew" ? "now" : "done";
    return {
      value: "brew",
      name: "Brew",
      state,
      result:
        state === "done" && drink.shot
          ? resultOf(units, drink.shot)
          : `${units.written("weight", drink.recipe.targetYield)} (${ratioOf(drink.recipe.dose, drink.recipe.targetYield)})`,
      canOpen: canLookBack(),
    };
  };
  const hasSummary = () =>
    drink.stage === "done" || (drink.shot?.phase === "over" && !["setup", "stoppedEarly"].includes(drink.stage));
  const milkInWords = () => {
    const { milk, inDrink, time } = drink.milk;
    if (drink.stage === "done") return drink.added > 0 ? `${milk.name}, ${secondsOf(Math.floor(drink.added))}` : "";
    // There's less room once the summary is there too.
    if (hasSummary()) return `${milk.name}, ${secondsOf(time)}`;
    return `${milk.name}, ${units.written(inVolume(milk), inDrink)} (${secondsOf(time)})`;
  };
  const waterInWords = () => {
    if (drink.stage !== "done") return units.written("water", drink.turned.settings.water.amount);
    return drink.added > 0 ? units.written("water", drink.added) : "";
  };
  const addition = (): Step<Shown> | undefined => {
    const { adds, hasCoffee } = about();
    if (!adds) return undefined;
    const isMilk = adds === "milk";
    const isAdded = drink.added > 0;
    const canGoAhead = drink.waitsFor !== undefined || drink.spareShot !== undefined || !hasCoffee;
    return {
      value: adds,
      name: isMilk ? "Milk" : "Water",
      state: now() === adds ? "now" : !isOver() ? "ahead" : isAdded ? "done" : "skipped",
      result: isMilk ? milkInWords() : waterInWords(),
      // Without coffee, there's nothing before it that has to be done.
      canOpen: isOver() ? isMilk && isAdded : isByHand() && canGoAhead,
      tone: isMilk ? "steam" : "water",
    };
  };
  const summary = (): Step<Shown> => ({
    value: "summary",
    name: "Summary",
    state: isOver() ? "now" : "ahead",
    result: drink.summaryIn === undefined ? "" : `in ${secondsOf(drink.summaryIn)}`,
    canOpen: drink.stage === "done",
    tone: "home",
  });
  const steps = () =>
    [setup(), about().hasCoffee ? brew() : undefined, addition(), hasSummary() ? summary() : undefined].filter(
      (step) => step !== undefined,
    );
  const canStartOver = () => ["brew", "dripping", "milk", "water"].includes(drink.stage);
  return (
    <>
      <div class={styles.row}>
        <Steps
          steps={steps()}
          open={shown()}
          onOpen={(step) => (step === "setup" && canBecome() ? setIsMenuOpen(true) : drink.open(step))}
          onFirst={(name) => (first = name)}
        />
        <div class={styles.end}>
          <Show
            when={drink.undo}
            fallback={
              <Show
                when={canStartOver()}
                fallback={
                  <Show when={now() === "setup" && props.onEarlier}>
                    <button type="button" class={styles.link} onClick={() => props.onEarlier?.()}>
                      Earlier drinks
                    </button>
                  </Show>
                }
              >
                <button
                  type="button"
                  class={styles.link}
                  onClick={() => (drink.shot ? setIsAsking(true) : drink.startOver())}
                >
                  Start over
                </button>
              </Show>
            }
          >
            {(undo) => (
              <button type="button" class={styles.link} onClick={() => undo()()}>
                Undo
              </button>
            )}
          </Show>
        </div>
      </div>
      <Show when={isMenuOpen()}>
        <DrinkMenu withOnly={canBecome()} onClose={() => setIsMenuOpen(false)} />
      </Show>
      <Show when={isAsking()}>
        <StartOver onClose={() => setIsAsking(false)} />
      </Show>
    </>
  );
}

/** A shot can't be undone, so it asks first. */
function StartOver(props: { readonly onClose: () => void }) {
  const drink = useDrink();
  return (
    <Sheet
      title="Start over?"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onClose()}>Keep going</Pill>
          <Pill
            isMain
            onPress={() => {
              props.onClose();
              drink.startNew();
            }}
          >
            Start over
          </Pill>
        </>
      }
    >
      <p>The shot you pulled stays in the history. Your settings don't change.</p>
    </Sheet>
  );
}
